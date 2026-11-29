import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const vendor = (name: string) => prisma.vendor.findFirstOrThrow({ where: { name } });
const draftBill = (billNumber: string) => prisma.vendorBill.findFirstOrThrow({ where: { billNumber, status: 'DRAFT' } });

describe('purchase-to-payment, end to end', () => {
  const state = { requestId: '', poId: '', invoiceId: '', lines: [] as Array<{ id: string; quantity: number }> };

  it('1–2. a purchase request is created and reviewed', async () => {
    const roaster = await vendor('Trinity River Roasters');
    const espresso = await prisma.purchaseItem.findFirstOrThrow({ where: { vendorId: roaster.id, sku: 'ESP-5LB' } });
    const res = await api().post('/api/procurement/requests').send({
      vendorId: roaster.id, neededBy: '2026-12-02', justification: 'Holiday weekend espresso buffer',
      lines: [
        { itemId: espresso.id, description: espresso.name, quantity: 10, estUnitCents: 60_00 },
        { description: 'Decaf espresso, 5 lb', quantity: 2, estUnitCents: 66_00 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'SUBMITTED', requestNumber: expect.stringMatching(/^PR-\d{4}$/) });
    state.requestId = res.body.data.id;

    expect((await api().post(`/api/procurement/requests/${state.requestId}/convert`).send({})).status).toBe(409); // not approved yet
    const reviewed = await api().post(`/api/procurement/requests/${state.requestId}/review`).send({ decision: 'APPROVED', note: 'OK' });
    expect(reviewed.body.data.status).toBe('APPROVED');
  });

  it('3. the approved request becomes a draft PO at catalog prices', async () => {
    const res = await api().post(`/api/procurement/requests/${state.requestId}/convert`).send({});
    expect(res.status).toBe(201);
    const po = res.body.data;
    state.poId = po.id;
    expect(po).toMatchObject({ status: 'DRAFT', expectedDate: '2026-12-02', totalCents: 10 * 62_50 + 2 * 66_00 });
    expect(po.lines[0]).toMatchObject({ unitPriceCents: 62_50, account: { code: '1200' } }); // catalog price, not the estimate
    expect(po.requests[0].id).toBe(state.requestId);
    state.lines = po.lines.map((l: { id: string; quantity: number }) => ({ id: l.id, quantity: l.quantity }));
    expect((await prisma.purchaseRequest.findUniqueOrThrow({ where: { id: state.requestId } })).status).toBe('CONVERTED');
  });

  it('4. the PO is submitted, approved and sent to the vendor', async () => {
    expect((await api().post(`/api/procurement/orders/${state.poId}/order`)).status).toBe(409); // must be approved first
    expect((await api().post(`/api/procurement/orders/${state.poId}/submit`)).body.data.status).toBe('SUBMITTED');
    const edit = await api().put(`/api/procurement/orders/${state.poId}`).send({ vendorId: 'x', orderDate: TODAY, expectedDate: TODAY, lines: [{ description: 'Anything', quantity: 1, unitPriceCents: 1 }] });
    expect(edit.status).toBe(409); // only drafts are editable
    expect((await api().post(`/api/procurement/orders/${state.poId}/approve`).send({})).body.data.status).toBe('APPROVED');
    expect((await api().post(`/api/procurement/orders/${state.poId}/order`)).body.data.status).toBe('ORDERED');
  });

  it('5. goods are received in two deliveries; over-receipt is rejected', async () => {
    const [espresso, decaf] = state.lines;
    const partial = await api().post(`/api/procurement/orders/${state.poId}/receipts`).send({
      receivedOn: TODAY, lines: [{ poLineId: espresso!.id, quantityReceived: 6 }, { poLineId: decaf!.id, quantityReceived: 2 }],
    });
    expect(partial.status).toBe(201);
    expect(partial.body.data).toMatchObject({ status: 'PARTIALLY_RECEIVED', receivedPct: 67 });

    const over = await api().post(`/api/procurement/orders/${state.poId}/receipts`).send({ receivedOn: TODAY, lines: [{ poLineId: espresso!.id, quantityReceived: 5 }] });
    expect(over.status).toBe(409);
    expect((await api().post(`/api/procurement/orders/${state.poId}/cancel`).send({ reason: 'changed mind' })).status).toBe(409);

    const rest = await api().post(`/api/procurement/orders/${state.poId}/receipts`).send({ receivedOn: TODAY, lines: [{ poLineId: espresso!.id, quantityReceived: 4 }] });
    expect(rest.body.data.status).toBe('RECEIVED');
    expect(rest.body.data.receipts).toHaveLength(2);
  });

  it('6–7. the vendor invoice is recorded from the PO and matches', async () => {
    const draft = (await api().get(`/api/procurement/orders/${state.poId}/invoice-draft`)).body.data;
    expect(draft.lines.map((l: { quantity: number }) => l.quantity)).toEqual([10, 2]);
    const res = await api().post('/api/procurement/invoices').send({ ...draft, billNumber: 'TRR-2611-9001', issueDate: TODAY });
    expect(res.status).toBe(201);
    state.invoiceId = res.body.data.id;
    expect(res.body.data).toMatchObject({ status: 'DRAFT', matchStatus: 'MATCHED', amountCents: 757_00, dueDate: '2026-12-12' });
    expect(res.body.data.comparison.every((r: { priceOk: boolean; quantityOk: boolean }) => r.priceOk && r.quantityOk)).toBe(true);
  });

  it('8. approval posts Dr Inventory / Cr Accounts Payable', async () => {
    const before = { inv: await balance('1200'), ap: await balance('2000') };
    const res = await api().post(`/api/procurement/invoices/${state.invoiceId}/approve`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('OPEN');
    expect(await balance('1200')).toBe(before.inv + 757_00);
    expect(await balance('2000')).toBe(before.ap - 757_00);
    const entry = (await api().get(`/api/finance/journal/${res.body.data.entries[0].id}`)).body.data;
    expect(entry.totals.difference).toBe(0);
  });

  it('9–10. payment posts Dr AP / Cr cash and shows in history and spend', async () => {
    const roaster = await vendor('Trinity River Roasters');
    const spendBefore = (await api().get(`/api/procurement/vendors/${roaster.id}`)).body.data.totals.lifetimeCents;
    const before = { cash: await balance('1000'), ap: await balance('2000') };
    const res = await api().post(`/api/procurement/invoices/${state.invoiceId}/payments`).send({ date: TODAY, amountCents: 757_00, method: 'ACH' });
    expect(res.body.data.status).toBe('PAID');
    expect(await balance('1000')).toBe(before.cash - 757_00);
    expect(await balance('2000')).toBe(before.ap + 757_00);

    const profile = (await api().get(`/api/procurement/vendors/${roaster.id}`)).body.data;
    expect(profile.totals.lifetimeCents).toBe(spendBefore); // spend counted at approval, not again at payment
    expect(profile.payments[0]).toMatchObject({ billNumber: 'TRR-2611-9001', amountCents: 757_00, entry: { number: expect.stringMatching(/^JE-/) } });
    const po = (await api().get(`/api/procurement/orders/${state.poId}`)).body.data;
    expect(po.invoices[0]).toMatchObject({ status: 'PAID', matchStatus: 'MATCHED' });
    const history = (await api().get('/api/procurement/payments')).body.data.history;
    expect(history[0].bill.billNumber).toBe('TRR-2611-9001');
  });
});

describe('invoice matching never auto-approves a mismatch', () => {
  it('has one seeded exception of each type', async () => {
    const list = (await api().get('/api/procurement/invoices').query({ match: 'EXCEPTION' })).body.data;
    expect(list.flatMap((i: { issueTypes: string[] }) => i.issueTypes).sort()).toEqual(['DUPLICATE', 'MISSING_PO', 'PRICE', 'QUANTITY']);
  });

  it('blocks approval, then matches once the price is corrected', async () => {
    const bill = await draftBill('LSD-2611-W25');
    const blocked = await api().post(`/api/procurement/invoices/${bill.id}/approve`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details[0]).toMatchObject({ type: 'PRICE' });
    expect((await api().post(`/api/finance/bills/${bill.id}/approve`)).status).toBe(409); // the Finance path is gated too

    const inv = (await api().get(`/api/procurement/invoices/${bill.id}`)).body.data;
    const corrected = await api().put(`/api/procurement/invoices/${bill.id}`).send({
      vendorId: inv.vendor.id, purchaseOrderId: inv.purchaseOrder.id, billNumber: inv.billNumber, issueDate: inv.issueDate, description: inv.description,
      lines: inv.invoiceLines.map((l: { poLineId: string; description: string; quantity: number; unitPriceCents: number }) => ({ ...l, unitPriceCents: l.description.startsWith('Oat') ? 3_85 : l.unitPriceCents })),
    });
    expect(corrected.body.data.matchStatus).toBe('MATCHED');
    expect(corrected.body.data.issues[0].resolution).toBe('CORRECTED');
    expect((await api().post(`/api/procurement/invoices/${bill.id}/approve`)).status).toBe(200);
  });

  it('lets the owner accept a difference with a note, which is audited', async () => {
    const bill = await draftBill('GCP-2611-H20');
    const inv = (await api().get(`/api/procurement/invoices/${bill.id}`)).body.data;
    const issue = inv.issues.find((i: { resolution: string }) => i.resolution === 'OPEN');
    expect((await api().post(`/api/procurement/invoices/${bill.id}/issues/${issue.id}/accept`).send({ note: '' })).status).toBe(400);
    const res = await api().post(`/api/procurement/invoices/${bill.id}/issues/${issue.id}/accept`).send({ note: 'Vendor confirmed back-order ships Dec 2; paying in full per terms.' });
    expect(res.body.data.matchStatus).toBe('OVERRIDDEN');
    expect(await prisma.auditLog.count({ where: { entityId: bill.id, summary: { contains: 'Accepted a match difference' } } })).toBe(1);
    expect((await api().post(`/api/procurement/invoices/${bill.id}/approve`)).status).toBe(200);
  });

  it('receiving the back-order clears a quantity exception automatically', async () => {
    await reseed();
    const bill = await draftBill('GCP-2611-H20');
    const po = (await api().get(`/api/procurement/orders/${bill.purchaseOrderId}`)).body.data;
    expect(po.isLate).toBe(true);
    await api().post(`/api/procurement/orders/${po.id}/receipts`).send({ receivedOn: TODAY, lines: [{ poLineId: po.lines[0].id, quantityReceived: 5 }] });
    expect((await draftBill('GCP-2611-H20')).matchStatus).toBe('MATCHED');
  });

  it('duplicates are resolved by voiding the copy', async () => {
    const dup = await draftBill('OCB-2611-1077');
    const ap = await balance('2000');
    const res = await api().post(`/api/procurement/invoices/${dup.id}/void`).send({ reason: 'Duplicate of the Nov 16 statement' });
    expect(res.body.data.status).toBe('VOID');
    expect(await balance('2000')).toBe(ap); // a draft never posted, so voiding it changes nothing in the ledger
    expect((await draftBill('BBS-2611-P07')).matchStatus).toBe('EXCEPTION'); // other holds are untouched
  });
});

describe('vendors and performance', () => {
  it('lists the directory and builds full profiles', async () => {
    const list = (await api().get('/api/procurement/vendors')).body.data;
    expect(list).toHaveLength(17);
    expect(list[0]).toMatchObject({ vendorNumber: 'V-1001', name: 'Trinity River Roasters', requiresPo: true });
    const dairy = await vendor('Lone Star Dairy Co-op');
    const p = (await api().get(`/api/procurement/vendors/${dairy.id}`)).body.data;
    expect(p.taxIdRef).toMatch(/^\*\*-\*\*\*\d{4}$/);
    expect(p.contracts.length).toBeGreaterThan(0);
    expect(p.items.length).toBe(5);
    expect(p.notesLog.length).toBeGreaterThan(0);
    expect(p.totals.outstandingCents).toBeGreaterThanOrEqual(0);
  });

  it('an on-hold vendor cannot receive new POs', async () => {
    const cleaning = await vendor('Sparkline Janitorial Supply');
    await api().post(`/api/procurement/vendors/${cleaning.id}/status`).send({ status: 'ON_HOLD', reason: 'Invoice dispute' });
    const res = await api().post('/api/procurement/orders').send({ vendorId: cleaning.id, orderDate: TODAY, expectedDate: '2026-12-01', lines: [{ description: 'Sanitizer', quantity: 2, unitPriceCents: 12_00 }] });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/on hold/);
  });

  it('scores delivery and invoice accuracy from real POs and receipts', async () => {
    const rows = (await api().get('/api/procurement/performance')).body.data.rows as Array<Record<string, unknown>>;
    const by = (n: string) => rows.find((r) => r.name === n)!;
    expect(by('Oak Cliff Bakehouse')).toMatchObject({ onTimePct: 100, lateDeliveries: 0, avgLeadDays: 1 });
    expect(by('GreenCup Packaging Supply').lateDeliveries).toBeGreaterThanOrEqual(2);
    expect(by('Trinity River Roasters').discrepancies).toBeGreaterThanOrEqual(1);
    expect(by('Redbud Mutual Insurance').contractEndDate).toBe('2026-12-31');
  });

  it('reports supplier concentration from posted spend', async () => {
    await reseed();
    const o = (await api().get('/api/procurement/overview')).body.data;
    const bills = await prisma.vendorBill.findMany({ where: { status: { in: ['OPEN', 'PARTIAL', 'PAID'] }, issueDate: { gte: new Date('2025-11-28T00:00:00Z') }, vendor: { category: { in: ['COFFEE', 'DAIRY', 'FOOD', 'PACKAGING', 'BEVERAGE_SUPPLIES', 'CLEANING', 'EQUIPMENT_SUPPLY'] } } }, include: { vendor: true } });
    const total = bills.reduce((s, b) => s + b.amountCents, 0);
    const top = bills.filter((b) => b.vendor.name === o.concentration.top.name).reduce((s, b) => s + b.amountCents, 0);
    expect(o.concentration.totalCents).toBe(total);
    expect(o.concentration.top.sharePct).toBeCloseTo((top / total) * 100, 1);
    expect(o.counts).toMatchObject({ requestsToReview: 1, posToApprove: 1, exceptions: 4 });
    expect(o.counts.lateDeliveries).toBeGreaterThanOrEqual(1);
  });
});

describe('payments and dashboard', () => {
  it('pays several invoices in one batch, each with its own journal entry', async () => {
    const summary = (await api().get('/api/procurement/payments')).body.data;
    const pick = summary.overdue.slice(0, 2);
    expect(pick).toHaveLength(2);
    const cash = await balance('1000');
    const res = await api().post('/api/procurement/payments/batch').send({ date: TODAY, method: 'ACH', billIds: pick.map((b: { id: string }) => b.id) });
    expect(res.status).toBe(201);
    expect(await balance('1000')).toBe(cash - res.body.data.totalCents);
    expect(await prisma.vendorPayment.count({ where: { billId: { in: pick.map((b: { id: string }) => b.id) }, date: new Date(`${TODAY}T12:00:00Z`) } })).toBe(2);
    expect((await api().post('/api/procurement/payments/batch').send({ date: TODAY, billIds: [pick[0].id] })).status).toBe(409);
  });

  it('surfaces procurement work on the executive dashboard', async () => {
    await reseed();
    const items = (await api().get('/api/dashboard/action-items')).body.data as Array<{ id: string; severity: string }>;
    expect(items.filter((i) => i.id.startsWith('match:'))).toHaveLength(4);
    expect(items.some((i) => i.id.startsWith('po:'))).toBe(true);
    expect(items.some((i) => i.id.startsWith('request:'))).toBe(true);
    expect(items.find((i) => i.id.startsWith('delivery:'))?.severity).toBe('high');
  });

  it('finds purchase orders in global search', async () => {
    const res = (await api().get('/api/search').query({ q: 'PO-10' })).body.data;
    expect(res.groups.find((g: { group: string }) => g.group === 'orders').hits.length).toBeGreaterThan(0);
  });
});
