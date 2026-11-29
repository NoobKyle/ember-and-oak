import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { priceInvoice } from '../../src/services/accounting/receivables';
import { accountId, api, balance, reseed } from './helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

async function novemberIncome() {
  const res = await api().get('/api/finance/reports/income-statement').query({ from: '2026-11-01', to: '2026-11-30' });
  return res.body.data;
}

describe('accounts payable', () => {
  let billId = '';

  it('creates a multi-line draft that does not touch the ledger until approved', async () => {
    const vendor = await prisma.vendor.findFirstOrThrow({ where: { name: 'Metroplex Espresso Service' } });
    const apBefore = await balance('2000');
    const res = await api().post('/api/finance/bills').send({
      vendorId: vendor.id, billNumber: 'MES-TEST-1', issueDate: '2026-11-12', description: 'Grinder service and parts',
      lines: [
        { accountId: await accountId('6400'), description: 'Labor', amountCents: 180_00 },
        { accountId: await accountId('6960'), description: 'Replacement burrs', amountCents: 95_50 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'DRAFT', amountCents: 275_50, dueDate: '2026-11-27' }); // NET 15
    billId = res.body.data.id;
    expect(await balance('2000')).toBe(apBefore);
  });

  it('approval recognizes the expense on the invoice date (accrual basis)', async () => {
    const before = { ap: await balance('2000'), repairs: await balance('6400'), cash: await balance('1000') };
    const incomeBefore = await novemberIncome();
    const res = await api().post(`/api/finance/bills/${billId}/approve`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('OPEN');
    expect(await balance('2000')).toBe(before.ap - 275_50); // credit
    expect(await balance('6400')).toBe(before.repairs + 180_00);
    expect(await balance('1000')).toBe(before.cash); // no cash moves until paid

    const incomeAfter = await novemberIncome();
    expect(incomeAfter.netIncome[0]).toBe(incomeBefore.netIncome[0] - 275_50);
    expect((await api().post(`/api/finance/bills/${billId}/approve`)).status).toBe(409);
  });

  it('records partial then full payment and rejects overpayment', async () => {
    const before = { ap: await balance('2000'), cash: await balance('1000') };
    const over = await api().post(`/api/finance/bills/${billId}/payments`).send({ date: '2026-11-20', amountCents: 300_00, method: 'ACH' });
    expect(over.status).toBe(400);

    const partial = await api().post(`/api/finance/bills/${billId}/payments`).send({ date: '2026-11-20', amountCents: 100_00, method: 'CHECK', reference: '1051' });
    expect(partial.status).toBe(201);
    expect(partial.body.data).toMatchObject({ status: 'PARTIAL', paidCents: 100_00, balanceCents: 175_50 });

    const rest = await api().post(`/api/finance/bills/${billId}/payments`).send({ date: '2026-11-22', amountCents: 175_50, method: 'ACH' });
    expect(rest.body.data).toMatchObject({ status: 'PAID', balanceCents: 0, paidOn: '2026-11-22' });
    expect(rest.body.data.payments).toHaveLength(2);
    expect(await balance('2000')).toBe(before.ap + 275_50);
    expect(await balance('1000')).toBe(before.cash - 275_50);
  });

  it('voids an approved, unpaid bill by reversing its accrual', async () => {
    const vendor = await prisma.vendor.findFirstOrThrow({ where: { name: 'Sparkline Janitorial Supply' } });
    const created = await api().post('/api/finance/bills').send({
      vendorId: vendor.id, billNumber: 'SJS-DUP', issueDate: '2026-11-15', description: 'Duplicate invoice',
      lines: [{ accountId: await accountId('6410'), description: 'Supplies', amountCents: 64_00 }],
    });
    await api().post(`/api/finance/bills/${created.body.data.id}/approve`);
    const ap = await balance('2000');
    const res = await api().post(`/api/finance/bills/${created.body.data.id}/void`).send({ reason: 'Vendor sent it twice' });
    expect(res.body.data.status).toBe('VOID');
    expect(await balance('2000')).toBe(ap + 64_00);
    expect(res.body.data.entries).toHaveLength(2); // accrual + reversal
  });

  it('ages unpaid bills by days past due', async () => {
    const aging = (await api().get('/api/finance/bills/aging').query({ asOf: '2026-11-27' })).body.data;
    const okafor = aging.rows.find((r: { name: string }) => r.name === 'Okafor & Lane CPAs');
    expect(okafor.buckets.d1_30).toBe(475_00);
    expect(aging.totalCents).toBe(-(await balance('2000', '2026-11-27')));
  });
});

describe('accounts receivable', () => {
  it('prices invoices in integer cents and taxes only taxable lines', () => {
    const r = priceInvoice([
      { accountId: 'a', description: 'Coffee service', quantityMilli: 3_000, unitPriceCents: 45_00, taxable: true },
      { accountId: 'b', description: 'Whole-bean bags', quantityMilli: 2_000, unitPriceCents: 18_50, taxable: false },
    ]);
    expect(r).toMatchObject({ subtotalCents: 172_00, taxCents: 11_14, totalCents: 183_14 }); // 8.25% of 135.00 = 11.1375
  });

  it('recognizes revenue when the invoice is issued, not when it is paid', async () => {
    const customer = await prisma.customer.findFirstOrThrow({ where: { name: 'Bishop Arts Dental Group' } });
    const draft = await api().post('/api/finance/invoices').send({
      customerId: customer.id, issueDate: '2026-11-23', description: 'Holiday open-house coffee bar',
      lines: [{ accountId: await accountId('4030'), description: 'Coffee bar, 3 hours', quantityMilli: 1_000, unitPriceCents: 640_00, taxable: true }],
    });
    expect(draft.status).toBe(201);
    const before = { ar: await balance('1100'), revenue: await balance('4030'), tax: await balance('2100') };
    const issued = await api().post(`/api/finance/invoices/${draft.body.data.id}/issue`);
    expect(issued.body.data).toMatchObject({ status: 'OPEN', totalCents: 692_80, dueDate: '2026-12-23' });
    expect(await balance('1100')).toBe(before.ar + 692_80);
    expect(await balance('4030')).toBe(before.revenue - 640_00);
    expect(await balance('2100')).toBe(before.tax - 52_80);

    const paid = await api().post(`/api/finance/invoices/${draft.body.data.id}/payments`).send({ date: '2026-11-26', amountCents: 692_80, method: 'ACH' });
    expect(paid.body.data.status).toBe('PAID');
    expect(await balance('1100')).toBe(before.ar);
    expect(await balance('4030')).toBe(before.revenue - 640_00); // revenue unchanged by collection
  });

  it('ages receivables into buckets', async () => {
    const aging = (await api().get('/api/finance/invoices/aging').query({ asOf: '2026-11-27' })).body.data;
    const tenth = aging.rows.find((r: { name: string }) => r.name === 'Tenth Street Architects');
    expect(tenth.buckets.d1_30).toBeGreaterThan(0);
    expect(aging.totalCents).toBe(await balance('1100', '2026-11-27'));
  });
});
