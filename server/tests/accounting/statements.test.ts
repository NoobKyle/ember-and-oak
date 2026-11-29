import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from './helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

describe('financial statements', () => {
  it('the balance sheet balances at several dates', async () => {
    for (const asOf of ['2025-03-31', '2025-06-30', '2025-12-31', '2026-06-30', '2026-11-27']) {
      const bs = (await api().get('/api/finance/reports/balance-sheet').query({ asOf })).body.data;
      expect(bs.balanced, asOf).toBe(true);
      expect(bs.assets.total).toBe(bs.totalLiabilitiesAndEquity);
    }
  });

  it('net income for 2026 equals the change in earnings on the balance sheet', async () => {
    const is = (await api().get('/api/finance/reports/income-statement').query({ from: '2026-01-01', to: '2026-10-31' })).body.data;
    const end = (await api().get('/api/finance/reports/balance-sheet').query({ asOf: '2026-10-31' })).body.data;
    const currentYear = end.equity.lines.find((l: { name: string }) => l.name.startsWith('Net income'));
    expect(currentYear.amountCents).toBe(is.netIncome[0]);

    // Accounts bear it out: revenue less expenses from the raw ledger.
    const lines = await prisma.journalLine.findMany({
      where: { account: { type: { in: ['REVENUE', 'EXPENSE'] } }, entry: { status: 'POSTED', date: { gte: new Date('2026-01-01'), lte: new Date('2026-10-31T23:59:59Z') } } },
    });
    expect(is.netIncome[0]).toBe(lines.reduce((s, l) => s + l.creditCents - l.debitCents, 0));
  });

  it('income statement sections roll up and monthly columns sum to the total', async () => {
    const total = (await api().get('/api/finance/reports/income-statement').query({ from: '2026-07-01', to: '2026-09-30' })).body.data;
    const monthly = (await api().get('/api/finance/reports/income-statement').query({ from: '2026-07-01', to: '2026-09-30', columns: 'month' })).body.data;
    expect(monthly.columns).toHaveLength(3);
    expect(monthly.netIncome.reduce((s: number, v: number) => s + v, 0)).toBe(total.netIncome[0]);
    const revenue = total.sections.find((s: { key: string }) => s.key === 'revenue');
    expect(total.grossProfit[0]).toBe(revenue.totals[0] - total.sections.find((s: { key: string }) => s.key === 'cogs').totals[0]);
  });

  it('cash flow sections sum to the change in cash', async () => {
    const cf = (await api().get('/api/finance/reports/cash-flow').query({ from: '2026-01-01', to: '2026-10-31' })).body.data;
    const sections = cf.sections.reduce((s: number, x: { totalCents: number }) => s + x.totalCents, 0);
    expect(sections).toBe(cf.netChangeCents);
    expect(cf.reconciles).toBe(true);
    const cashStart = (await balance('1000', '2025-12-31')) + (await balance('1010', '2025-12-31'));
    const cashEnd = (await balance('1000', '2026-10-31')) + (await balance('1010', '2026-10-31'));
    expect(cf.beginningCashCents).toBe(cashStart);
    expect(cf.endingCashCents).toBe(cashEnd);
    // The savings transfers are internal and must not appear as cash flows.
    expect(JSON.stringify(cf.sections)).not.toMatch(/savings/i);
  });

  it('classifies startup activity into investing and financing', async () => {
    const cf = (await api().get('/api/finance/reports/cash-flow').query({ from: '2025-01-01', to: '2025-06-30' })).body.data;
    const section = (key: string) => cf.sections.find((s: { key: string }) => s.key === key);
    const investing = section('investing');
    const financing = section('financing');
    expect(investing.items.find((i: { label: string }) => i.label.startsWith('Purchases of equipment')).amountCents).toBeLessThan(-100_000_00);
    expect(financing.items.find((i: { label: string }) => i.label === 'Loan proceeds').amountCents).toBe(100_000_00);
    expect(financing.items.find((i: { label: string }) => i.label === 'Owner contributions').amountCents).toBe(85_000_00);
    expect(cf.nonCash[0].amountCents).toBe(22_000_00); // equipment financed directly by the lender
  });

  it('trial balance totals agree and each balance equals its line sum', async () => {
    const tb = (await api().get('/api/finance/reports/trial-balance').query({ asOf: '2026-11-27' })).body.data;
    expect(tb.balanced).toBe(true);
    expect(tb.totalDebits).toBe(tb.totalCredits);
    const cash = tb.rows.find((r: { code: string }) => r.code === '1000');
    expect(cash.debitCents).toBe(await balance('1000', '2026-11-27'));
  });

  it('general ledger running balance ends at the account balance', async () => {
    const id = (await prisma.ledgerAccount.findFirstOrThrow({ where: { code: '2000' } })).id;
    const gl = (await api().get('/api/finance/reports/general-ledger').query({ from: '2026-10-01', to: '2026-10-31', accountId: id })).body.data;
    const ap = gl.accounts[0];
    expect(ap.openingCents).toBe(await balance('2000', '2026-09-30'));
    expect(ap.closingCents).toBe(await balance('2000', '2026-10-31'));
    expect(ap.openingCents + ap.debitsCents - ap.creditsCents).toBe(ap.closingCents);
  });

  it('expense report totals match the income statement', async () => {
    const range = { from: '2026-10-01', to: '2026-10-31' };
    const exp = (await api().get('/api/finance/reports/expenses').query(range)).body.data;
    const is = (await api().get('/api/finance/reports/income-statement').query(range)).body.data;
    const isExpenses = is.sections.filter((s: { key: string }) => !['revenue', 'otherIncome'].includes(s.key)).reduce((t: number, s: { totals: number[] }) => t + s.totals[0]!, 0);
    expect(exp.totalCents).toBe(isExpenses);
    expect(exp.vendors[0].amountCents).toBeGreaterThan(0);
  });

  it('exports statements as CSV with exact decimal amounts', async () => {
    const res = await api().get('/api/finance/reports/trial-balance').query({ asOf: '2026-10-31', format: 'csv' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/trial-balance-2026-10-31\.csv/);
    const rows = res.text.trim().split('\r\n');
    expect(rows[0]).toBe('Account,Name,Debit,Credit');
    const total = rows.at(-1)!.split(',');
    expect(total[2]).toBe(total[3]);
    expect(total[2]).toMatch(/^\d+\.\d{2}$/);
  });

  it('rejects inverted date ranges', async () => {
    const res = await api().get('/api/finance/reports/cash-flow').query({ from: '2026-10-31', to: '2026-10-01' });
    expect(res.status).toBe(400);
  });
});

describe('depreciation', () => {
  it('the asset schedule ties to accumulated depreciation in the ledger', async () => {
    const schedule = (await api().get('/api/finance/depreciation').query({ month: '2026-10' })).body.data;
    expect(schedule.totals.accumulatedCents).toBe(-(await balance('1590', '2026-10-31')));
    expect(schedule.totals.bookValueCents).toBe(schedule.totals.costCents - schedule.totals.accumulatedCents);
  });

  it('posts one month of depreciation for an open period, once', async () => {
    const schedule = (await api().get('/api/finance/depreciation').query({ month: '2026-11' })).body.data;
    const before = await balance('6900');
    const res = await api().post('/api/finance/depreciation/run').send({ month: '2026-11' });
    expect(res.status).toBe(201);
    expect(res.body.data.totals.debits).toBe(schedule.totals.monthlyCents);
    expect(await balance('6900')).toBe(before + schedule.totals.monthlyCents);
    expect((await api().post('/api/finance/depreciation/run').send({ month: '2026-11' })).status).toBe(409);
    expect((await api().post('/api/finance/depreciation/run').send({ month: '2026-10' })).status).toBe(409); // closed or done
  });
});
