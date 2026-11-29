import type {
  ActivityItem,
  ComparedValue,
  DashboardSummary,
  DashboardTrends,
  ExpenseBreakdown,
  PeriodOption,
} from '@ember/shared';
import { ACCOUNT_CODES } from '@ember/shared';
import { prisma } from '../database/client';
import { AppError } from '../utils/AppError';
import { addDays, fromIsoDay, monthEnd, monthLabel, monthOf, shiftMonth, toIsoDay } from '../utils/dates';
import { getBusinessDate } from './businessDate.service';
import { getCurrentCompanyId } from './company.service';
import { accountBalances, cashMovementsByMonth, incomeStatementByMonth, loadAccounts, monthlyAccountTotals } from './accounting/ledger';

async function loadPeriods(companyId: string): Promise<PeriodOption[]> {
  const periods = await prisma.accountingPeriod.findMany({ where: { companyId }, orderBy: { month: 'asc' } });
  return periods.map((p) => ({
    month: p.month,
    label: monthLabel(p.month),
    status: p.status as PeriodOption['status'],
    closed: p.status !== 'OPEN',
  }));
}

/** Requested month, or the latest closed month so KPIs aren't distorted by an open period. */
function resolvePeriod(periods: PeriodOption[], month?: string): PeriodOption {
  if (month) {
    const found = periods.find((p) => p.month === month);
    if (!found) throw AppError.notFound(`No accounting period for ${month}`);
    return found;
  }
  const latestClosed = [...periods].reverse().find((p) => p.closed) ?? periods.at(-1);
  if (!latestClosed) throw AppError.notFound('No accounting periods. Run `npm run db:seed`.');
  return latestClosed;
}

const compared = (value: number, prior: number | null | undefined): ComparedValue => ({ value, prior: prior ?? null });

export async function getSummary(month?: string): Promise<DashboardSummary> {
  const companyId = await getCurrentCompanyId();
  const [businessDate, periods, totals] = await Promise.all([
    getBusinessDate(companyId),
    loadPeriods(companyId),
    monthlyAccountTotals(companyId),
  ]);
  const period = resolvePeriod(periods, month);
  const priorMonth = shiftMonth(period.month, -1);
  const pnl = incomeStatementByMonth(totals);
  const current = pnl.get(period.month);
  const prior = pnl.get(priorMonth);

  const balancesAsOf = period.closed ? monthEnd(period.month) : businessDate;
  const [balances, priorBalances, accounts] = await Promise.all([
    accountBalances(companyId, balancesAsOf),
    accountBalances(companyId, monthEnd(priorMonth)),
    loadAccounts(companyId),
  ]);
  const bal = (m: Map<string, number>, code: string) => m.get(code) ?? 0;
  // Cash = every cash account (checking + savings).
  const cashCodes = accounts.filter((a) => a.subtype === 'CASH').map((a) => a.code);
  const cashOf = (m: Map<string, number>) => cashCodes.reduce((s, c) => s + bal(m, c), 0);

  const today = fromIsoDay(businessDate);
  const in60 = fromIsoDay(addDays(businessDate, 60));
  const unpaid = { in: ['OPEN', 'PARTIAL'] };

  const [overdueBills, overdueInvoices, employees, vendors, assets, maintenanceOpen, maintenanceOverdue, complianceSoon, complianceOverdue, nextCompliance] =
    await Promise.all([
      prisma.vendorBill.aggregate({ where: { companyId, status: unpaid, dueDate: { lt: today } }, _count: true, _sum: { amountCents: true, paidCents: true } }),
      prisma.customerInvoice.aggregate({ where: { companyId, status: unpaid, dueDate: { lt: today } }, _count: true, _sum: { totalCents: true, paidCents: true } }),
      prisma.employee.count({ where: { companyId, status: 'ACTIVE' } }),
      prisma.vendor.count({ where: { companyId, status: 'ACTIVE' } }),
      prisma.asset.aggregate({ where: { companyId, status: { notIn: ['DISPOSED', 'RETIRED'] } }, _count: true, _sum: { costCents: true } }),
      prisma.maintenanceTask.count({ where: { companyId, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] } } }),
      prisma.maintenanceTask.count({ where: { companyId, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] }, dueDate: { lt: today } } }),
      prisma.complianceItem.count({ where: { companyId, status: 'UPCOMING', dueDate: { gte: today, lte: in60 } } }),
      prisma.complianceItem.count({ where: { companyId, status: 'UPCOMING', dueDate: { lt: today } } }),
      prisma.complianceItem.findFirst({ where: { companyId, status: 'UPCOMING', dueDate: { gte: today } }, orderBy: { dueDate: 'asc' } }),
    ]);

  return {
    businessDate,
    period,
    periods,
    balancesAsOf,
    financial: {
      revenue: compared(current?.revenue ?? 0, prior?.revenue),
      expenses: compared(current?.totalExpenses ?? 0, prior?.totalExpenses),
      operatingIncome: compared(current?.operatingIncome ?? 0, prior?.operatingIncome),
      payroll: compared(current?.expenses.payroll ?? 0, prior?.expenses.payroll),
      cash: compared(cashOf(balances), cashOf(priorBalances)),
      // Liabilities carry credit balances; report them as positive amounts owed.
      accountsPayable: compared(-bal(balances, ACCOUNT_CODES.accountsPayable), -bal(priorBalances, ACCOUNT_CODES.accountsPayable)),
      accountsReceivable: compared(bal(balances, ACCOUNT_CODES.accountsReceivable), bal(priorBalances, ACCOUNT_CODES.accountsReceivable)),
      overduePayables: {
        count: overdueBills._count,
        amountCents: (overdueBills._sum.amountCents ?? 0) - (overdueBills._sum.paidCents ?? 0),
      },
      overdueReceivables: {
        count: overdueInvoices._count,
        amountCents: (overdueInvoices._sum.totalCents ?? 0) - (overdueInvoices._sum.paidCents ?? 0),
      },
    },
    operations: {
      activeEmployees: employees,
      activeVendors: vendors,
      assets: { count: assets._count, costCents: assets._sum.costCents ?? 0 },
      maintenance: { open: maintenanceOpen, overdue: maintenanceOverdue },
      compliance: {
        dueWithin60Days: complianceSoon,
        overdue: complianceOverdue,
        nextDue: nextCompliance ? { title: nextCompliance.title, dueDate: toIsoDay(nextCompliance.dueDate) } : null,
      },
    },
  };
}

export async function getTrends(months: number): Promise<DashboardTrends> {
  const companyId = await getCurrentCompanyId();
  const [businessDate, periods, totals] = await Promise.all([
    getBusinessDate(companyId),
    loadPeriods(companyId),
    monthlyAccountTotals(companyId),
  ]);
  const pnl = incomeStatementByMonth(totals);
  const movements = await cashMovementsByMonth(companyId);
  // Running month-end cash across all cash accounts (internal transfers net out).
  const cash = new Map<string, { cashIn: number; cashOut: number; endingCash: number }>();
  let running = 0;
  for (const [month, m] of [...movements].sort(([a], [b]) => a.localeCompare(b))) {
    running += m.cashIn - m.cashOut;
    cash.set(month, { ...m, endingCash: running });
  }
  const last = monthOf(businessDate);
  const closedByMonth = new Map(periods.map((p) => [p.month, p.closed]));

  const points = Array.from({ length: months }, (_, i) => shiftMonth(last, i - months + 1)).map((month) => {
    const r = pnl.get(month);
    const c = cash.get(month);
    return {
      month,
      label: monthLabel(month, 'short'),
      closed: closedByMonth.get(month) ?? false,
      revenue: r?.revenue ?? 0,
      expenses: r?.expenses ?? { cogs: 0, payroll: 0, occupancy: 0, operating: 0, depreciation: 0, interest: 0 },
      totalExpenses: r?.totalExpenses ?? 0,
      operatingIncome: r?.operatingIncome ?? 0,
      netIncome: r?.netIncome ?? 0,
      cashIn: c?.cashIn ?? 0,
      cashOut: c?.cashOut ?? 0,
      endingCash: c?.endingCash ?? [...cash.entries()].filter(([m]) => m < month).at(-1)?.[1].endingCash ?? 0,
    };
  });
  return { points };
}

export async function getExpenseBreakdown(month?: string): Promise<ExpenseBreakdown> {
  const companyId = await getCurrentCompanyId();
  const [periods, totals] = await Promise.all([loadPeriods(companyId), monthlyAccountTotals(companyId)]);
  const period = resolvePeriod(periods, month);
  const r = incomeStatementByMonth(totals).get(period.month);
  const categories = (r?.byAccount ?? []).filter((c) => c.amountCents > 0).sort((a, b) => b.amountCents - a.amountCents);
  return {
    month: period.month,
    closed: period.closed,
    totalCents: categories.reduce((s, c) => s + c.amountCents, 0),
    categories,
  };
}

export async function getRecentActivity(limit = 6): Promise<ActivityItem[]> {
  const companyId = await getCurrentCompanyId();
  const businessDate = await getBusinessDate(companyId);
  const events = await prisma.companyEvent.findMany({
    where: { companyId, date: { lte: fromIsoDay(businessDate) } },
    orderBy: { date: 'desc' },
    take: limit,
  });
  return events.map((e) => ({
    id: e.id, date: toIsoDay(e.date), type: e.type, title: e.title, description: e.description, amountCents: e.amountCents,
  }));
}
