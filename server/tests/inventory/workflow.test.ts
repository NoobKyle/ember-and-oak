import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const item = (sku: string) => prisma.inventoryItem.findFirstOrThrow({ where: { sku } });
const location = (code: string) => prisma.storageLocation.findFirstOrThrow({ where: { code } });
const getItem = async (sku: string) => (await api().get(`/api/inventory/items/${(await item(sku)).id}`)).body.data;
const recon = async () => (await api().get('/api/inventory/overview')).body.data.reconciliation;
const entryLines = async (id: string) => {
  const e = await prisma.journalEntry.findUniqueOrThrow({ where: { id }, include: { lines: { include: { account: true } } } });
  return Object.fromEntries(e.lines.map((l) => [l.account.code, l.debitCents - l.creditCents]));
};

describe('seeded inventory', () => {
  it('ties the stock subledger to GL 1200 through received-not-invoiced goods', async () => {
    const r = await recon();
    expect(r.ties).toBe(true);
    expect(r.unexplainedCents).toBe(0);
    expect(r.glCents).toBe(await balance('1200'));
    expect(r.receivedNotInvoicedCents).toBe(2_014_10); // this week's dairy top-up and holiday cups, invoices on hold
  });

  it('values stock at weighted average; total = sum of categories; expensed supplies excluded', async () => {
    const v = (await api().get('/api/inventory/valuation')).body.data;
    expect(v.method).toBe('WEIGHTED_AVERAGE');
    expect(v.totalCents).toBe(v.byCategory.reduce((s: number, c: { valueCents: number }) => s + c.valueCents, 0));
    expect(v.totalCents).toBe((await recon()).subledgerCents);
    expect(v.byCategory.map((c: { category: string }) => c.category)).not.toContain('CLEANING');
    expect(v.series.at(-1).valueCents).toBe(v.totalCents);
    const cafiza = await getItem('CAFIZA-20');
    expect(cafiza).toMatchObject({ valuation: 'EXPENSED', valueCents: 0 });
    expect(cafiza.unitCostCents).toBe(14_25);
  });

  it('has every alert type', async () => {
    const alerts = (await api().get('/api/inventory/alerts')).body.data as Array<{ type: string; item: { sku: string } }>;
    const of = (type: string) => alerts.filter((a) => a.type === type).map((a) => a.item.sku);
    expect(of('REORDER')).toEqual(expect.arrayContaining(['COLD16-CS', 'CHAI-32', 'CAFIZA-20']));
    expect(of('EXPIRED')).toEqual(['HH-QT']);
    expect(of('DISCREPANCY')).toEqual(['ESP-5LB']);
    expect(of('UNUSUAL_CONSUMPTION')).toContain('CUP16-CS');
  });

  it('item detail shows balances by location, history with running totals and purchases', async () => {
    const rtl = await getItem('RTL-12OZ');
    expect(rtl.balances.reduce((s: number, b: { qty: number }) => s + b.qty, 0)).toBe(rtl.onHand);
    expect(rtl.history[0].qtyAfter).toBe(rtl.onHand);
    expect(rtl.history[0].valueAfterCents).toBe(rtl.valueCents);
    expect(rtl.purchases.length).toBeGreaterThan(5);
    expect(rtl.lastPurchaseDate).toMatch(/^2026-11-/);
  });
});

describe('stock transactions post to the ledger', () => {
  it('consumption relieves inventory at weighted average: Dr COGS – Dairy / Cr Inventory', async () => {
    const before = await getItem('WHL-GAL');
    const gl = await balance('1200');
    const res = await api().post('/api/inventory/transactions').send({
      type: 'CONSUMPTION', date: TODAY, memo: 'Thanksgiving weekend usage',
      lines: [{ itemId: before.id, locationId: before.location.id, quantity: 10 }],
    });
    expect(res.status).toBe(201);
    const cost = Math.round((10 * before.valueCents) / before.onHand);
    expect(res.body.data.movements[0]).toMatchObject({ qtyDelta: -10, valueDeltaCents: -cost });
    expect(await entryLines(res.body.data.entry.id)).toEqual({ '5010': cost, '1200': -cost });
    expect(await balance('1200')).toBe(gl - cost);
    expect((await getItem('WHL-GAL')).onHand).toBe(before.onHand - 10);
    expect((await recon()).ties).toBe(true);
  });

  it('refuses to issue more than the location holds', async () => {
    const esp = await getItem('ESP-5LB');
    const res = await api().post('/api/inventory/transactions').send({
      type: 'CONSUMPTION', date: TODAY, memo: 'Too much', lines: [{ itemId: esp.id, locationId: esp.location.id, quantity: esp.onHand + 1 }],
    });
    expect(res.status).toBe(409);
  });

  it('refuses back-dated movements before the item’s latest activity', async () => {
    const milk = await getItem('WHL-GAL');
    const res = await api().post('/api/inventory/transactions').send({
      type: 'CONSUMPTION', date: '2026-11-20', memo: 'Late entry', lines: [{ itemId: milk.id, locationId: milk.location.id, quantity: 1 }],
    });
    expect(res.status).toBe(409);
  });

  it('damaged and expired stock go to Inventory Shrinkage & Spoilage (5050)', async () => {
    const hh = await getItem('HH-QT');
    const shrink = await balance('5050');
    const res = await api().post('/api/inventory/transactions').send({
      type: 'EXPIRED', date: TODAY, memo: 'Pulled Nov 9 half & half', lines: [{ itemId: hh.id, locationId: hh.location.id, quantity: 22 }],
    });
    expect(res.status).toBe(201);
    const cost = -res.body.data.movements[0].valueDeltaCents;
    expect(await balance('5050')).toBe(shrink + cost);
    const alerts = (await api().get('/api/inventory/alerts')).body.data as Array<{ type: string }>;
    expect(alerts.some((a) => a.type === 'EXPIRED')).toBe(false); // FIFO: the expired layer is gone
  });

  it('transfers move units between locations without changing value or posting', async () => {
    const rtl = await getItem('RTL-12OZ');
    const [dry, retail] = [await location('DRY'), await location('RETAIL')];
    const res = await api().post('/api/inventory/transactions').send({
      type: 'TRANSFER', date: TODAY, memo: 'Holiday display', lines: [{ itemId: rtl.id, fromLocationId: dry.id, toLocationId: retail.id, quantity: 2 }],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.entry).toBeNull();
    const after = await getItem('RTL-12OZ');
    const at = (d: typeof after, id: string) => d.balances.find((b: { locationId: string }) => b.locationId === id)?.qty ?? 0;
    expect(at(after, retail.id)).toBe(at(rtl, retail.id) + 2);
    expect(at(after, dry.id)).toBe(at(rtl, dry.id) - 2);
    expect(after.valueCents).toBe(rtl.valueCents);
    expect(after.onHand).toBe(rtl.onHand);
  });

  it('a count difference becomes an adjustment and a discrepancy to review', async () => {
    const tea = await getItem('TEA-1LB');
    const res = await api().post('/api/inventory/counts').send({
      date: TODAY, memo: 'Month-end spot count', counts: [{ itemId: tea.id, locationId: tea.location.id, countedQty: tea.onHand - 2 }],
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ adjusted: 1 });
    const alerts = (await api().get('/api/inventory/alerts')).body.data as Array<{ type: string; item: { sku: string }; movementId: string }>;
    const teaAlert = alerts.find((a) => a.type === 'DISCREPANCY' && a.item.sku === 'TEA-1LB')!;
    expect(teaAlert).toBeDefined();
    expect((await api().post(`/api/inventory/discrepancies/${teaAlert.movementId}/review`).send({ note: 'Two tins used for the tea tasting, not logged.' })).status).toBe(200);
    const after = (await api().get('/api/inventory/alerts')).body.data as Array<{ type: string; item: { sku: string } }>;
    expect(after.some((a) => a.type === 'DISCREPANCY' && a.item.sku === 'TEA-1LB')).toBe(false);
  });

  it('expensed supplies bought by card: Dr Cleaning supplies / Cr credit card, quantity only in stock', async () => {
    const cafiza = await getItem('CAFIZA-20');
    const [cleaning, card] = [await balance('6410'), await balance('2050')];
    const res = await api().post('/api/inventory/transactions').send({
      type: 'RECEIPT', date: TODAY, memo: 'Grabbed two tubs at the supply store', paidFrom: 'CARD',
      lines: [{ itemId: cafiza.id, locationId: cafiza.location.id, quantity: 2, unitCostCents: 15_10 }],
    });
    expect(res.status).toBe(201);
    expect(await balance('6410')).toBe(cleaning + 30_20);
    expect(await balance('2050')).toBe(card - 30_20);
    expect((await getItem('CAFIZA-20'))).toMatchObject({ onHand: cafiza.onHand + 2, valueCents: 0 });
  });
});

describe('low-stock alerts → purchase order → receipt → invoice', () => {
  const state = { poId: '', invoiceId: '' };

  it('creates a draft PO from reorder alerts at catalog prices', async () => {
    const cold = await item('COLD16-CS');
    const res = await api().post('/api/inventory/reorder').send({ orderDate: TODAY, items: [{ itemId: cold.id, packs: 4 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.orders).toHaveLength(1);
    state.poId = res.body.data.orders[0].id;
    const po = (await api().get(`/api/procurement/orders/${state.poId}`)).body.data;
    expect(po).toMatchObject({ status: 'DRAFT', totalCents: 4 * 88_00, vendor: { name: 'GreenCup Packaging Supply' } });
    expect(po.lines[0]).toMatchObject({ quantity: 4, unitPriceCents: 88_00 });
  });

  it('receiving the PO puts stock on the shelf at PO cost; the GL waits for the invoice', async () => {
    for (const step of ['submit', 'approve', 'order']) expect((await api().post(`/api/procurement/orders/${state.poId}/${step}`).send({})).status).toBe(200);
    const before = { item: await getItem('COLD16-CS'), recon: await recon(), gl: await balance('1200') };
    const alerts = (await api().get('/api/inventory/alerts')).body.data as Array<{ type: string; item: { sku: string } }>;
    expect(alerts.find((a) => a.item.sku === 'COLD16-CS')?.type).toBe('LOW_STOCK'); // ordered, so no longer a reorder
    const po = (await api().get(`/api/procurement/orders/${state.poId}`)).body.data;
    const res = await api().post(`/api/procurement/orders/${state.poId}/receipts`).send({ receivedOn: TODAY, lines: [{ poLineId: po.lines[0].id, quantityReceived: 4 }] });
    expect(res.status).toBe(201);
    const after = await getItem('COLD16-CS');
    expect(after.onHand).toBe(before.item.onHand + 4000);
    expect(after.valueCents).toBe(before.item.valueCents + 352_00);
    expect(after.status).toBe('OK');
    expect(await balance('1200')).toBe(before.gl);
    const r = await recon();
    expect(r.receivedNotInvoicedCents).toBe(before.recon.receivedNotInvoicedCents + 352_00);
    expect(r.ties).toBe(true);
  });

  it('approving a higher-priced invoice moves the difference into stock value', async () => {
    const draft = (await api().get(`/api/procurement/orders/${state.poId}/invoice-draft`)).body.data;
    const res = await api().post('/api/procurement/invoices').send({
      ...draft, billNumber: 'GCP-2611-R88', issueDate: TODAY, lines: draft.lines.map((l: object) => ({ ...l, unitPriceCents: 90_00 })),
    });
    state.invoiceId = res.body.data.id;
    expect(res.body.data.matchStatus).toBe('EXCEPTION'); // 2.3% over the PO price
    const issue = res.body.data.issues[0];
    await api().post(`/api/procurement/invoices/${state.invoiceId}/issues/${issue.id}/accept`).send({ note: 'Resin surcharge confirmed with Tyler' });
    const before = { item: await getItem('COLD16-CS'), gl: await balance('1200') };
    expect((await api().post(`/api/procurement/invoices/${state.invoiceId}/approve`)).status).toBe(200);
    expect(await balance('1200')).toBe(before.gl + 360_00);
    const after = await getItem('COLD16-CS');
    expect(after.valueCents).toBe(before.item.valueCents + 8_00); // billed $360 vs PO $352
    expect(after.history[0]).toMatchObject({ type: 'COST_ADJUSTMENT', qtyDelta: 0, valueDeltaCents: 8_00 });
    const r = await recon();
    expect(r.ties).toBe(true);
    expect(r.glCents).toBe(await balance('1200'));
  });

  it('voiding the invoice reverses its cost adjustment', async () => {
    const before = await getItem('COLD16-CS');
    expect((await api().post(`/api/procurement/invoices/${state.invoiceId}/void`).send({ reason: 'Vendor re-issuing at PO price' })).status).toBe(200);
    expect((await getItem('COLD16-CS')).valueCents).toBe(before.valueCents - 8_00);
    expect((await recon()).ties).toBe(true);
  });

  it('inventory journal entries cannot be reversed from the journal directly', async () => {
    const txn = await prisma.inventoryTransaction.findFirstOrThrow({ where: { type: 'CONSUMPTION', journalEntryId: { not: null } } });
    const res = await api().post(`/api/finance/journal/${txn.journalEntryId}/reverse`).send({});
    expect(res.status).toBe(409);
  });

  it('search finds stock items by SKU', async () => {
    const res = await api().get('/api/search').query({ q: 'CHAI-32' });
    expect(res.body.data.groups.find((g: { group: string }) => g.group === 'inventory').hits[0].title).toMatch(/Chai/);
  });
});
