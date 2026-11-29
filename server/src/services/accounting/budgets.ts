import { applyRateBps, type BudgetStatus } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { monthEnd, monthLabel, shiftMonth } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { accountMovements, loadAccounts, monthlyAccountTotals } from './ledger';

const monthsOf = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

/** Revenue lines are targets (over = favorable); expense lines are limits (over = unfavorable). */
export function variance(type: string, budgetCents: number, actualCents: number) {
  const varianceCents = actualCents - budgetCents;
  const favorable = type === 'REVENUE' ? varianceCents >= 0 : varianceCents <= 0;
  return { varianceCents, favorable, ratio: budgetCents === 0 ? null : varianceCents / budgetCents };
}

export async function listBudgets(companyId: string) {
  const budgets = await prisma.budget.findMany({
    where: { companyId },
    include: { lines: { include: { account: { select: { type: true } } } } },
    orderBy: [{ fiscalYear: 'desc' }, { name: 'asc' }],
  });
  return budgets.map((b) => ({
    id: b.id, name: b.name, fiscalYear: b.fiscalYear, status: b.status, notes: b.notes,
    revenueTargetCents: b.lines.filter((l) => l.account.type === 'REVENUE').reduce((s, l) => s + l.amountCents, 0),
    expenseLimitCents: b.lines.filter((l) => l.account.type === 'EXPENSE').reduce((s, l) => s + l.amountCents, 0),
    lineCount: b.lines.length,
  }));
}

/** Account × month grid for editing. Includes every active revenue and expense account. */
export async function getBudget(companyId: string, id: string) {
  const budget = await prisma.budget.findFirst({ where: { id, companyId }, include: { lines: true } });
  if (!budget) throw AppError.notFound('Budget not found');
  const accounts = (await loadAccounts(companyId)).filter((a) => (a.type === 'REVENUE' || a.type === 'EXPENSE') && (a.isActive || budget.lines.some((l) => l.accountId === a.id)));
  const months = monthsOf(budget.fiscalYear);
  const amount = new Map(budget.lines.map((l) => [`${l.accountId}:${l.month}`, l.amountCents]));
  const rows = accounts.map((a) => {
    const values = months.map((m) => amount.get(`${a.id}:${m}`) ?? 0);
    return { accountId: a.id, code: a.code, name: a.name, type: a.type, category: a.reportingCategory, months: values, totalCents: values.reduce((s, v) => s + v, 0) };
  });
  const sumBy = (type: string) => months.map((_, i) => rows.filter((r) => r.type === type).reduce((s, r) => s + r.months[i]!, 0));
  const revenue = sumBy('REVENUE');
  const expenses = sumBy('EXPENSE');
  return {
    id: budget.id, name: budget.name, fiscalYear: budget.fiscalYear, status: budget.status, notes: budget.notes,
    months: months.map((m) => ({ month: m, label: monthLabel(m, 'short') })),
    rows,
    totals: { revenue, expenses, netIncome: months.map((_, i) => revenue[i]! - expenses[i]!) },
  };
}

export async function createBudget(ctx: AccountingContext, input: { name: string; fiscalYear: number; basis: 'blank' | 'prior-year'; growthBps?: number; notes?: string | null }) {
  const exists = await prisma.budget.findUnique({ where: { companyId_name: { companyId: ctx.companyId, name: input.name } } });
  if (exists) throw conflict(`A budget named "${input.name}" already exists`);
  const lines: Array<{ accountId: string; month: string; amountCents: number }> = [];

  if (input.basis === 'prior-year') {
    // Same month last year × (1 + growth). Uses posted actuals only.
    const [accounts, totals] = await Promise.all([loadAccounts(ctx.companyId), monthlyAccountTotals(ctx.companyId)]);
    const byCode = new Map(accounts.map((a) => [a.code, a]));
    const growth = 10_000 + (input.growthBps ?? 0);
    for (const t of totals) {
      const a = byCode.get(t.code);
      if (!a || !a.isActive || (a.type !== 'REVENUE' && a.type !== 'EXPENSE')) continue;
      if (Number(t.month.slice(0, 4)) !== input.fiscalYear - 1) continue;
      const actual = a.type === 'REVENUE' ? t.creditCents - t.debitCents : t.debitCents - t.creditCents;
      if (actual <= 0) continue;
      lines.push({ accountId: a.id, month: shiftMonth(t.month, 12), amountCents: applyRateBps(actual, growth) });
    }
  }

  const budget = await prisma.budget.create({
    data: { companyId: ctx.companyId, name: input.name, fiscalYear: input.fiscalYear, status: 'DRAFT', notes: input.notes ?? null, lines: { create: lines } },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Budget', entityId: budget.id, summary: `Created budget ${budget.name}` });
  return budget;
}

/** Upserts grid cells. A zero amount removes the line. */
export async function updateBudgetLines(ctx: AccountingContext, id: string, cells: Array<{ accountId: string; month: string; amountCents: number }>) {
  const budget = await prisma.budget.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!budget) throw AppError.notFound('Budget not found');
  if (budget.status === 'ARCHIVED') throw conflict('Archived budgets are read-only');
  for (const c of cells) {
    if (!Number.isSafeInteger(c.amountCents) || c.amountCents < 0) throw AppError.badRequest('Budget amounts must be non-negative whole cents');
    if (!c.month.startsWith(`${budget.fiscalYear}-`)) throw AppError.badRequest(`${c.month} is outside fiscal year ${budget.fiscalYear}`);
  }
  await prisma.$transaction(async (tx) => {
    for (const c of cells) {
      const key = { budgetId_accountId_month: { budgetId: id, accountId: c.accountId, month: c.month } };
      if (c.amountCents === 0) await tx.budgetLine.deleteMany({ where: { budgetId: id, accountId: c.accountId, month: c.month } });
      else await tx.budgetLine.upsert({ where: key, create: { budgetId: id, accountId: c.accountId, month: c.month, amountCents: c.amountCents }, update: { amountCents: c.amountCents } });
    }
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Budget', entityId: id, summary: `Updated ${cells.length} budget cell${cells.length === 1 ? '' : 's'}` });
  });
  return getBudget(ctx.companyId, id);
}

/** Only one ACTIVE budget per fiscal year; activating archives the previous one. */
export async function setBudgetStatus(ctx: AccountingContext, id: string, status: BudgetStatus) {
  const budget = await prisma.budget.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!budget) throw AppError.notFound('Budget not found');
  await prisma.$transaction(async (tx) => {
    if (status === 'ACTIVE') {
      await tx.budget.updateMany({ where: { companyId: ctx.companyId, fiscalYear: budget.fiscalYear, status: 'ACTIVE', id: { not: id } }, data: { status: 'ARCHIVED' } });
    }
    await tx.budget.update({ where: { id }, data: { status } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Budget', entityId: id, summary: `Budget ${budget.name} set to ${status.toLowerCase()}` });
  });
  return getBudget(ctx.companyId, id);
}

export async function activeBudgetFor(companyId: string, year: number) {
  return prisma.budget.findFirst({ where: { companyId, fiscalYear: year, status: 'ACTIVE' } });
}

/** Budget vs actual for a month range within the budget's fiscal year. */
export async function budgetVsActual(companyId: string, budgetId: string, range: { fromMonth: string; toMonth: string }) {
  const budget = await prisma.budget.findFirst({ where: { id: budgetId, companyId }, include: { lines: true } });
  if (!budget) throw AppError.notFound('Budget not found');
  if (range.fromMonth > range.toMonth) throw AppError.badRequest('Start month must be on or before end month');
  const accounts = (await loadAccounts(companyId)).filter((a) => a.type === 'REVENUE' || a.type === 'EXPENSE');
  const moves = await accountMovements(companyId, { from: `${range.fromMonth}-01`, to: monthEnd(range.toMonth) });
  const inRange = budget.lines.filter((l) => l.month >= range.fromMonth && l.month <= range.toMonth);
  const budgetByAccount = new Map<string, number>();
  for (const l of inRange) budgetByAccount.set(l.accountId, (budgetByAccount.get(l.accountId) ?? 0) + l.amountCents);

  const rows = accounts
    .map((a) => {
      const m = moves.get(a.code);
      const actual = m ? (a.type === 'REVENUE' ? m.creditCents - m.debitCents : m.debitCents - m.creditCents) : 0;
      const budgeted = budgetByAccount.get(a.id) ?? 0;
      return { accountId: a.id, code: a.code, name: a.name, type: a.type, category: a.reportingCategory, budgetCents: budgeted, actualCents: actual, ...variance(a.type, budgeted, actual) };
    })
    .filter((r) => r.budgetCents !== 0 || r.actualCents !== 0);

  const sum = (type: string, key: 'budgetCents' | 'actualCents') => rows.filter((r) => r.type === type).reduce((s, r) => s + r[key], 0);
  const revenue = { budgetCents: sum('REVENUE', 'budgetCents'), actualCents: sum('REVENUE', 'actualCents') };
  const expenses = { budgetCents: sum('EXPENSE', 'budgetCents'), actualCents: sum('EXPENSE', 'actualCents') };
  const net = { budgetCents: revenue.budgetCents - expenses.budgetCents, actualCents: revenue.actualCents - expenses.actualCents };
  return {
    budget: { id: budget.id, name: budget.name, fiscalYear: budget.fiscalYear, status: budget.status },
    range,
    revenue: rows.filter((r) => r.type === 'REVENUE'),
    expenses: rows.filter((r) => r.type === 'EXPENSE'),
    totals: {
      revenue: { ...revenue, ...variance('REVENUE', revenue.budgetCents, revenue.actualCents) },
      expenses: { ...expenses, ...variance('EXPENSE', expenses.budgetCents, expenses.actualCents) },
      netIncome: { ...net, ...variance('REVENUE', net.budgetCents, net.actualCents) },
    },
  };
}
