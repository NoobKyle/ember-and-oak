import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { parseStatementCsv } from '../../src/services/accounting/banking';
import { variance } from '../../src/services/accounting/budgets';
import { accountId, api, reseed } from './helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

describe('budgets', () => {
  it('scores variances by account type', () => {
    expect(variance('REVENUE', 100_00, 120_00)).toMatchObject({ varianceCents: 20_00, favorable: true });
    expect(variance('EXPENSE', 100_00, 120_00)).toMatchObject({ varianceCents: 20_00, favorable: false });
    expect(variance('EXPENSE', 100_00, 80_00).favorable).toBe(true);
    expect(variance('EXPENSE', 0, 50_00).ratio).toBeNull();
  });

  it('budget vs actual uses ledger actuals', async () => {
    const budget = await prisma.budget.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const bva = (await api().get('/api/finance/reports/budget-vs-actual').query({ budgetId: budget.id, fromMonth: '2026-10', toMonth: '2026-10' })).body.data;
    const is = (await api().get('/api/finance/reports/income-statement').query({ from: '2026-10-01', to: '2026-10-31' })).body.data;
    const revenue = is.sections.filter((s: { key: string }) => s.key === 'revenue' || s.key === 'otherIncome').reduce((t: number, s: { totals: number[] }) => t + s.totals[0]!, 0);
    expect(bva.totals.revenue.actualCents).toBe(revenue);
    expect(bva.totals.netIncome.actualCents).toBe(is.netIncome[0]);
    // Catering was not in the plan, so it is pure favorable variance.
    const catering = bva.revenue.find((r: { code: string }) => r.code === '4030');
    expect(catering).toMatchObject({ budgetCents: 0, favorable: true });
  });

  it('flags the unbudgeted January espresso repair', async () => {
    const budget = await prisma.budget.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const bva = (await api().get('/api/finance/reports/budget-vs-actual').query({ budgetId: budget.id, fromMonth: '2026-01', toMonth: '2026-01' })).body.data;
    const repairs = bva.expenses.find((r: { code: string }) => r.code === '6400');
    expect(repairs.favorable).toBe(false);
    expect(repairs.varianceCents).toBeGreaterThan(2_000_00);
  });

  it('creates a budget from prior-year actuals, edits it, and activates it', async () => {
    const created = await api().post('/api/finance/budgets').send({ name: 'FY2027 Draft', fiscalYear: 2027, basis: 'prior-year', growthBps: 500 });
    expect(created.status).toBe(201);
    const rent = created.body.data.rows.find((r: { code: string }) => r.code === '6100');
    expect(rent.months[0]).toBe(Math.trunc((4_250_00 * 10_500 + 5_000) / 10_000)); // Jan 2026 rent × 1.05

    const edited = await api().put(`/api/finance/budgets/${created.body.data.id}/lines`).send({ cells: [{ accountId: await accountId('6500'), month: '2027-01', amountCents: 600_00 }] });
    expect(edited.body.data.rows.find((r: { code: string }) => r.code === '6500').months[0]).toBe(600_00);
    const bad = await api().put(`/api/finance/budgets/${created.body.data.id}/lines`).send({ cells: [{ accountId: await accountId('6500'), month: '2026-01', amountCents: 1 }] });
    expect(bad.status).toBe(400);

    await api().post(`/api/finance/budgets/${created.body.data.id}/status`).send({ status: 'ACTIVE' });
    expect((await prisma.budget.findUniqueOrThrow({ where: { id: created.body.data.id } })).status).toBe('ACTIVE');
  });
});

describe('bank reconciliation', () => {
  it('parses statement CSV with quotes, US dates and parenthesized amounts', () => {
    const { rows, errors } = parseStatementCsv('Date,Description,Amount\n11/26/2026,"DEPOSIT, BRANCH",1250.00\n2026-11-27,FEE,(4.50)\nbad,row');
    expect(rows).toEqual([
      { date: '2026-11-26', description: 'DEPOSIT, BRANCH', amountCents: 125_000, reference: null },
      { date: '2026-11-27', description: 'FEE', amountCents: -450, reference: null },
    ]);
    expect(errors).toHaveLength(1);
  });

  it('November is out by the unrecorded chargeback and cannot be completed yet', async () => {
    const rec = await prisma.bankReconciliation.findFirstOrThrow({ where: { status: 'IN_PROGRESS' } });
    const summary = (await api().get(`/api/finance/reconciliations/${rec.id}`)).body.data;
    expect(summary.unrecordedBankItems).toHaveLength(1);
    expect(summary.differenceCents).toBe(-12_50);
    expect(summary.outstandingPayments.length).toBeGreaterThan(0); // the uncleared check
    expect(summary.canComplete).toBe(false);
    expect((await api().post(`/api/finance/reconciliations/${rec.id}/complete`)).status).toBe(409);
  });

  it('booking the chargeback brings the difference to zero and completes', async () => {
    const rec = await prisma.bankReconciliation.findFirstOrThrow({ where: { status: 'IN_PROGRESS' } });
    const chargeback = await prisma.bankTransaction.findFirstOrThrow({ where: { status: 'UNMATCHED' } });
    const booked = await api().post(`/api/finance/bank-transactions/${chargeback.id}/book`).send({ accountId: await accountId('4000'), memo: 'Card dispute refund' });
    expect(booked.status).toBe(201);
    const summary = (await api().get(`/api/finance/reconciliations/${rec.id}`)).body.data;
    expect(summary.differenceCents).toBe(0);
    expect(summary.canComplete).toBe(true);
    const done = await api().post(`/api/finance/reconciliations/${rec.id}/complete`);
    expect(done.body.data.status).toBe('COMPLETED');
  });

  it('imports new statement lines, skips duplicates, and validates matches', async () => {
    const checking = await accountId('1000');
    const csv = 'date,description,amount\n2026-11-27,PAYROLL DIRECT DEPOSIT,-1.00\n2026-11-27,PAYROLL DIRECT DEPOSIT,-1.00';
    const res = await api().post(`/api/finance/bank-accounts/${checking}/import`).send({ csv });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ created: 1, duplicates: 1 });

    const txn = await prisma.bankTransaction.findFirstOrThrow({ where: { importBatch: res.body.data.batch } });
    const anyLine = await prisma.journalLine.findFirstOrThrow({ where: { accountId: checking, creditCents: { gt: 100 }, bankMatch: null } });
    const mismatch = await api().post(`/api/finance/bank-transactions/${txn.id}/match`).send({ lineId: anyLine.id });
    expect(mismatch.status).toBe(400);

    const bad = await api().post(`/api/finance/bank-accounts/${checking}/import`).send({ csv: 'date,description,amount\nnot-a-date,X,1' });
    expect(bad.status).toBe(400);
  });
});

describe('accounting periods', () => {
  it('owner review clears the dashboard action item', async () => {
    const before = (await api().get('/api/dashboard/action-items')).body.data;
    expect(before.some((i: { title: string }) => i.title === 'Review October 2026 financial statements')).toBe(true);
    const res = await api().post('/api/finance/periods/2026-10/review').send({ notes: 'Looks right' });
    expect(res.body.data.status).toBe('REVIEWED');
    const after = (await api().get('/api/dashboard/action-items')).body.data;
    expect(after.some((i: { title: string }) => i.title === 'Review October 2026 financial statements')).toBe(false);
  });

  it('reopening requires a reason; the open month cannot be closed early', async () => {
    expect((await api().post('/api/finance/periods/2026-10/reopen').send({ reason: '' })).status).toBe(400);
    const reopened = await api().post('/api/finance/periods/2026-10/reopen').send({ reason: 'Late vendor credit memo' });
    expect(reopened.body.data.status).toBe('OPEN');
    expect((await api().post('/api/finance/periods/2026-11/close')).status).toBe(409);
    const audit = await prisma.auditLog.findFirst({ where: { summary: 'Reopened 2026-10' } });
    expect(audit?.changes).toContain('Late vendor credit memo');
  });
});
