import { prisma } from '../../database/client';
import { monthEnd, monthLabel, monthOf, shiftMonth } from '../../utils/dates';
import type { AccountingContext } from './context';
import { accountBalances, loadAccounts, monthlyAccountTotals } from './ledger';
import { payablesAging } from './payables';
import { receivablesAging } from './receivables';

interface MonthFigures {
  revenue: number;
  expenses: number;
  netIncome: number;
  payroll: number;
}

const blank = (): MonthFigures => ({ revenue: 0, expenses: 0, netIncome: 0, payroll: 0 });

/** Finance landing page: position at the as-of date plus monthly and annual results. */
export async function financeOverview(ctx: AccountingContext, year?: number) {
  const businessYear = Number(ctx.businessDate.slice(0, 4));
  const y = year ?? businessYear;
  const asOf = y >= businessYear ? ctx.businessDate : `${y}-12-31`;

  const [accounts, totals, balances, periods, apAging, arAging] = await Promise.all([
    loadAccounts(ctx.companyId),
    monthlyAccountTotals(ctx.companyId),
    accountBalances(ctx.companyId, asOf),
    prisma.accountingPeriod.findMany({ where: { companyId: ctx.companyId } }),
    payablesAging(ctx.companyId, asOf),
    receivablesAging(ctx.companyId, asOf),
  ]);
  const typeOf = new Map(accounts.map((a) => [a.code, a]));

  const byMonth = new Map<string, MonthFigures>();
  for (const t of totals) {
    const a = typeOf.get(t.code);
    if (!a || (a.type !== 'REVENUE' && a.type !== 'EXPENSE')) continue;
    const f = byMonth.get(t.month) ?? blank();
    if (a.type === 'REVENUE') f.revenue += t.creditCents - t.debitCents;
    else {
      f.expenses += t.debitCents - t.creditCents;
      if (a.code === '6000' || a.code === '6010') f.payroll += t.debitCents - t.creditCents;
    }
    f.netIncome = f.revenue - f.expenses;
    byMonth.set(t.month, f);
  }

  const closed = new Set(periods.filter((p) => p.status !== 'OPEN').map((p) => p.month));
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).filter((m) => m <= monthOf(asOf));
  const latestClosed = [...months].reverse().find((m) => closed.has(m)) ?? months.at(-1) ?? monthOf(asOf);
  const prior = shiftMonth(latestClosed, -1);
  const ytd = months.reduce((acc, m) => {
    const f = byMonth.get(m) ?? blank();
    return { revenue: acc.revenue + f.revenue, expenses: acc.expenses + f.expenses, netIncome: acc.netIncome + f.netIncome, payroll: acc.payroll + f.payroll };
  }, blank());

  const natural = (code: string) => {
    const a = typeOf.get(code);
    const b = balances.get(code) ?? 0;
    return a?.normalBalance === 'CREDIT' ? -b : b;
  };
  const cash = accounts.filter((a) => a.subtype === 'CASH').reduce((s, a) => s + (balances.get(a.code) ?? 0), 0);
  const liabilities = accounts.filter((a) => a.type === 'LIABILITY').reduce((s, a) => s - (balances.get(a.code) ?? 0), 0);
  const priorEnd = await accountBalances(ctx.companyId, monthEnd(prior));
  const priorCash = accounts.filter((a) => a.subtype === 'CASH').reduce((s, a) => s + (priorEnd.get(a.code) ?? 0), 0);

  const years = [...new Set(totals.map((t) => Number(t.month.slice(0, 4))))].sort();
  const annual = years.map((yr) => {
    const f = [...byMonth].filter(([m]) => m.startsWith(`${yr}-`)).reduce((acc, [, v]) => ({
      revenue: acc.revenue + v.revenue, expenses: acc.expenses + v.expenses, netIncome: acc.netIncome + v.netIncome, payroll: acc.payroll + v.payroll,
    }), blank());
    return { year: yr, ...f, partial: yr === businessYear };
  });

  return {
    year: y,
    asOf,
    latestClosedMonth: { month: latestClosed, label: monthLabel(latestClosed), closed: closed.has(latestClosed) },
    kpis: {
      cashCents: cash,
      priorCashCents: priorCash,
      accountsPayableCents: natural('2000'),
      accountsReceivableCents: natural('1100'),
      totalLiabilitiesCents: liabilities,
      month: { ...(byMonth.get(latestClosed) ?? blank()) },
      priorMonth: { ...(byMonth.get(prior) ?? blank()) },
      ytd,
    },
    monthly: months.map((m) => ({ month: m, label: monthLabel(m, 'short'), closed: closed.has(m), ...(byMonth.get(m) ?? blank()) })),
    annual,
    aging: {
      payables: { totals: apAging.totals, totalCents: apAging.totalCents },
      receivables: { totals: arAging.totals, totalCents: arAging.totalCents },
    },
  };
}
