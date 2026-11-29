import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const asset = (assetTag: string) => prisma.asset.findFirstOrThrow({ where: { assetTag } });
const vendor = (name: string) => prisma.vendor.findFirstOrThrow({ where: { name } });
const task = (title: string) => prisma.maintenanceTask.findFirstOrThrow({ where: { title, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] } } });

describe('fixed asset register', () => {
  it('lists assets with cost, accumulated depreciation and book value that tie to the GL', async () => {
    const rows = (await api().get('/api/assets')).body.data as Array<{ costCents: number; accumulatedCents: number; bookValueCents: number }>;
    expect(rows).toHaveLength(await prisma.asset.count());
    for (const r of rows) expect(r.bookValueCents).toBe(r.costCents - r.accumulatedCents);
    expect(rows.reduce((s, r) => s + r.accumulatedCents, 0)).toBe(-(await balance('1590')));
    const fixed = (await Promise.all(['1500', '1510', '1520', '1530'].map((c) => balance(c)))).reduce((s, b) => s + b, 0);
    expect(rows.reduce((s, r) => s + r.costCents, 0)).toBe(fixed);
  });

  it('shows the posted and projected straight-line schedule for an asset', async () => {
    const eq = (await api().get(`/api/assets/${(await asset('EQ-001')).id}`)).body.data;
    expect(eq).toMatchObject({ depreciationMethod: 'STRAIGHT_LINE', costCents: 17_400_00, salvageCents: 1_500_00, usefulLifeMonths: 84, monthsPosted: 17 });
    const posted = eq.schedule.filter((r: { posted: boolean }) => r.posted);
    expect(posted).toHaveLength(17);
    expect(posted[0]).toMatchObject({ month: '2025-06', entry: { entryNumber: expect.any(Number) } });
    expect(eq.schedule).toHaveLength(84);
    expect(eq.schedule.at(-1).bookValueCents).toBe(1_500_00);
    expect(eq.accumulatedCents).toBe(posted.at(-1).accumulatedCents);
  });

  it('adds an asset bought on a vendor invoice: a draft bill to the asset account, depreciation from its start month', async () => {
    const supply = await vendor('Lone Star Restaurant Supply');
    const res = await api().post('/api/assets').send({
      name: 'Second milk frother', category: 'ESPRESSO_EQUIPMENT', location: 'Front bar', condition: 'EXCELLENT', vendorId: supply.id,
      purchaseDate: TODAY, costCents: 2_400_00, salvageCents: 0, usefulLifeMonths: 60, depreciationStart: '2026-12-01',
      funding: 'VENDOR_BILL', billNumber: 'LSRS-1127', warrantyExpiresOn: '2027-11-27',
    });
    expect(res.status).toBe(201);
    const a = res.body.data;
    expect(a).toMatchObject({ assetTag: 'EQ-010', account: { code: '1500' }, bill: { billNumber: 'LSRS-1127', status: 'DRAFT', amountCents: 2_400_00 }, accumulatedCents: 0 });
    expect(a.schedule[0]).toMatchObject({ month: '2026-12', amountCents: 40_00, posted: false });
    // Still a draft: cost can change (and the draft bill follows).
    const edited = await api().patch(`/api/assets/${a.id}`).send({ costCents: 2_520_00 });
    expect(edited.body.data.bill.amountCents).toBe(2_520_00);
    const draft = await prisma.vendorBill.findUniqueOrThrow({ where: { id: a.bill.id }, include: { lines: { include: { account: true } } } });
    expect(draft.lines[0]).toMatchObject({ amountCents: 2_520_00, account: { code: '1500' } });
  });

  it('a card purchase posts Dr asset / Cr credit card immediately', async () => {
    const card = await balance('2050');
    const res = await api().post('/api/assets').send({
      name: 'Back-office label printer', category: 'COMPUTER', location: 'Office', condition: 'EXCELLENT',
      purchaseDate: TODAY, costCents: 289_00, salvageCents: 0, usefulLifeMonths: 36, depreciationStart: '2026-12-01', funding: 'CARD',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.account.code).toBe('1520');
    expect(await balance('2050')).toBe(card - 289_00);
  });

  it('rejects salvage at or above cost', async () => {
    const res = await api().post('/api/assets').send({
      name: 'Bad', category: 'OTHER', location: 'Office', condition: 'GOOD', purchaseDate: TODAY, costCents: 100_00, salvageCents: 100_00,
      usefulLifeMonths: 12, depreciationStart: '2026-12-01', funding: 'RECORDED',
    });
    expect(res.status).toBe(400);
  });
});

describe('monthly depreciation', () => {
  it('posts November: one entry (Dr 6900 / Cr 1590) equal to the per-asset charges, once', async () => {
    const preview = (await api().get('/api/finance/depreciation').query({ month: '2026-11' })).body.data;
    const [expense, accumulated] = [await balance('6900'), await balance('1590')];
    const res = await api().post('/api/finance/depreciation/run').send({ month: '2026-11' });
    expect(res.status).toBe(201);
    const rows = await prisma.assetDepreciation.findMany({ where: { month: '2026-11' } });
    const total = rows.reduce((s, r) => s + r.amountCents, 0);
    expect(total).toBe(preview.totals.monthlyCents);
    expect(rows).toHaveLength((await prisma.asset.count()) - 2); // the two new assets start in December
    expect(await balance('6900')).toBe(expense + total);
    expect(await balance('1590')).toBe(accumulated - total);
    expect((await api().post('/api/finance/depreciation/run').send({ month: '2026-11' })).status).toBe(409);
  });

  it('a longer useful life applies prospectively; cost and start date are then locked', async () => {
    const eq = await asset('EQ-001');
    const before = (await api().get(`/api/assets/${eq.id}`)).body.data;
    const res = await api().patch(`/api/assets/${eq.id}`).send({ usefulLifeMonths: 120 });
    expect(res.status).toBe(200);
    const after = res.body.data;
    expect(after.accumulatedCents).toBe(before.accumulatedCents); // history unchanged
    expect(after.nextMonthCents).toBe(Math.floor((15_900_00 - before.accumulatedCents) / (120 - before.monthsPosted)));
    expect(after.schedule).toHaveLength(120);
    expect(after.schedule.at(-1).bookValueCents).toBe(1_500_00);

    expect((await api().patch(`/api/assets/${eq.id}`).send({ costCents: 18_000_00 })).status).toBe(409);
    expect((await api().patch(`/api/assets/${eq.id}`).send({ depreciationStart: '2025-07-01' })).status).toBe(409);
    expect((await api().patch(`/api/assets/${eq.id}`).send({ usefulLifeMonths: 12 })).status).toBe(409);
  });
});

describe('maintenance', () => {
  it('completing a repair with a vendor invoice creates a draft bill to Repairs & Maintenance', async () => {
    const t = await task('Replace worn door gasket on bar refrigerator');
    const service = await vendor('Metroplex Espresso Service');
    await api().patch(`/api/assets/maintenance/${t.id}`).send({ vendorId: service.id });
    const res = await api().post(`/api/assets/maintenance/${t.id}/complete`).send({
      completedOn: TODAY, resolution: 'Gasket replaced; unit holding 36°F.', costMethod: 'VENDOR_BILL', costCents: 145_00, billNumber: 'BDE-2611-0412',
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'RESOLVED', costCents: 145_00, costMethod: 'VENDOR_BILL', bill: { billNumber: 'BDE-2611-0412', status: 'DRAFT', amountCents: 145_00 } });
    const bill = await prisma.vendorBill.findUniqueOrThrow({ where: { id: res.body.data.bill.id }, include: { lines: { include: { account: true } } } });
    expect(bill.lines[0]!.account.code).toBe('6400');
    // Approving it in Payables posts the expense.
    const rm = await balance('6400');
    expect((await api().post(`/api/finance/bills/${bill.id}/approve`)).status).toBe(200);
    expect(await balance('6400')).toBe(rm + 145_00);
  });

  it('a card-paid repair posts Dr 6400 / Cr credit card; a recurring task schedules the next one', async () => {
    const t = await task('Descale and sanitize ice machine');
    const [rm, card] = [await balance('6400'), await balance('2050')];
    const res = await api().post(`/api/assets/maintenance/${t.id}/complete`).send({ completedOn: TODAY, resolution: 'Descaled; new filter.', costMethod: 'CARD', costCents: 62_40 });
    expect(res.body.data.entry).toBeTruthy();
    expect(await balance('6400')).toBe(rm + 62_40);
    expect(await balance('2050')).toBe(card - 62_40);
    const next = await prisma.maintenanceTask.findFirstOrThrow({ where: { title: t.title, status: { in: ['OPEN', 'ASSIGNED'] }, id: { not: t.id } } });
    expect(next.dueDate.toISOString().slice(0, 10)).toBe('2027-02-28');
  });

  it('refuses a warranty claim on an asset whose warranty has expired', async () => {
    const dw = await asset('DW-001'); // 12-month warranty ended June 2026
    const res = await api().post('/api/assets/maintenance').send({ type: 'WARRANTY_CLAIM', title: 'Wash arm motor', assetId: dw.id, priority: 'HIGH', dueDate: TODAY });
    expect(res.status).toBe(409);
    const rf = await asset('RF-001'); // 36-month warranty
    const ok = await api().post('/api/assets/maintenance').send({ type: 'WARRANTY_CLAIM', title: 'Door hinge cracked', assetId: rf.id, priority: 'MEDIUM', dueDate: '2026-12-04', claimRef: 'PL-WC-261127-1' });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ claimStatus: 'FILED', asset: { warrantyActive: true } });
  });

  it('a failed inspection opens a follow-up repair', async () => {
    const created = await api().post('/api/assets/maintenance').send({ type: 'INSPECTION', title: 'Grease trap inspection', priority: 'MEDIUM', dueDate: TODAY });
    const id = created.body.data.id;
    expect((await api().post(`/api/assets/maintenance/${id}/complete`).send({ completedOn: TODAY, resolution: 'Trap over 25% full.', costMethod: 'NONE' })).status).toBe(400); // result required
    const res = await api().post(`/api/assets/maintenance/${id}/complete`).send({ completedOn: TODAY, resolution: 'Trap over 25% full.', costMethod: 'NONE', inspectionResult: 'FAIL' });
    expect(res.body.data.followUps).toHaveLength(1);
    expect(res.body.data.followUps[0]).toMatchObject({ status: 'OPEN', dueDate: '2026-12-04' });
  });

  it('a breakdown marks the asset under repair until the repair is done', async () => {
    const grinder = await asset('EQ-005');
    const created = await api().post('/api/assets/maintenance').send({ type: 'REPAIR', title: 'Bulk grinder motor tripping', assetId: grinder.id, priority: 'HIGH', dueDate: TODAY, assetDown: true });
    expect(created.body.data.asset.status).toBe('UNDER_REPAIR');
    await api().post(`/api/assets/maintenance/${created.body.data.id}/complete`).send({ completedOn: TODAY, resolution: 'Reset thermal overload; cleaned vents.', costMethod: 'NONE' });
    expect((await asset('EQ-005')).status).toBe('IN_SERVICE');
  });
});

describe('dashboard', () => {
  it('surfaces stock alerts and an expiring warranty', async () => {
    const items = (await api().get('/api/dashboard/action-items')).body.data as Array<{ id: string; category: string; link: string; severity: string }>;
    expect(items.some((i) => i.id.startsWith('warranty:') && i.link.startsWith('/inventory/assets/'))).toBe(true);
    const stock = items.filter((i) => i.category === 'inventory');
    expect(stock.some((i) => i.severity === 'high')).toBe(true);
    expect(stock.some((i) => i.link === '/inventory/alerts')).toBe(true);
  });
});
