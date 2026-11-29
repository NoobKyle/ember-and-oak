import { ChartCard } from '@/components/charts/ChartCard';
import { CashFlowChart, CASH_SERIES } from '@/components/charts/CashFlowChart';
import { ExpenseBreakdownChart, toBreakdownRows, type BreakdownRow } from '@/components/charts/ExpenseBreakdownChart';
import { ExpenseTrendChart, toExpenseRows, type ExpenseTrendRow } from '@/components/charts/ExpenseTrendChart';
import { RevenueTrendChart } from '@/components/charts/RevenueTrendChart';
import { EXPENSE_SERIES } from '@/components/charts/chartTheme';
import { useDashboardTrends, useExpenseBreakdown } from '@/hooks/useDashboard';
import type { PeriodOption, TrendPoint } from '@/types';
import { formatMoney, formatPercent } from '@/utils/format';

const monthCell = (r: { label: string; month: string; closed?: boolean }) =>
  `${r.label} ${r.month.slice(0, 4)}${r.closed === false ? ' (MTD)' : ''}`;

export function RevenueTrendCard({ selectedMonth }: { selectedMonth?: string }) {
  const trends = useDashboardTrends(12);
  const points = trends.data?.points ?? [];
  const total12 = points.filter((p) => p.closed).reduce((s, p) => s + p.revenue, 0);
  return (
    <ChartCard<TrendPoint>
      title="Monthly revenue"
      subtitle={trends.data ? `Last 12 months · ${formatMoney(total12)} in closed months` : 'Last 12 months'}
      state={trends}
      isEmpty={points.every((p) => p.revenue === 0)}
      table={{
        caption: 'Monthly revenue',
        rows: points,
        rowKey: (r) => r.month,
        columns: [
          { key: 'month', header: 'Month', cell: monthCell },
          { key: 'revenue', header: 'Revenue', numeric: true, cell: (r) => formatMoney(r.revenue) },
          { key: 'op', header: 'Operating income', numeric: true, cell: (r) => (r.closed ? formatMoney(r.operatingIncome) : '—') },
        ],
      }}
    >
      <RevenueTrendChart points={points} selectedMonth={selectedMonth} />
    </ChartCard>
  );
}

export function ExpenseTrendCard() {
  const trends = useDashboardTrends(12);
  const rows = toExpenseRows(trends.data?.points ?? []);
  return (
    <ChartCard<ExpenseTrendRow>
      title="Monthly expenses"
      subtitle="Closed months, by expense group"
      legend={EXPENSE_SERIES.map((s) => ({ label: s.label, color: s.color }))}
      state={trends}
      isEmpty={rows.length === 0}
      table={{
        caption: 'Monthly expenses by group',
        rows,
        rowKey: (r) => r.month,
        columns: [
          { key: 'month', header: 'Month', cell: monthCell },
          ...EXPENSE_SERIES.map((s) => ({ key: s.key, header: s.label, numeric: true, cell: (r: ExpenseTrendRow) => formatMoney(r[s.key]) })),
          { key: 'total', header: 'Total', numeric: true, cell: (r) => <strong>{formatMoney(r.total)}</strong> },
        ],
      }}
    >
      <ExpenseTrendChart rows={rows} />
    </ChartCard>
  );
}

export function ExpenseBreakdownCard({ period }: { period?: PeriodOption }) {
  const breakdown = useExpenseBreakdown(period?.month);
  const rows = breakdown.data ? toBreakdownRows(breakdown.data.categories, breakdown.data.totalCents) : [];
  const groupsPresent = EXPENSE_SERIES.filter((s) => rows.some((r) => r.color === s.color));
  return (
    <ChartCard<BreakdownRow>
      title="Expense breakdown"
      subtitle={
        breakdown.data
          ? `${period?.label ?? breakdown.data.month} · ${formatMoney(breakdown.data.totalCents)} total${breakdown.data.closed ? '' : ' (open period)'}`
          : 'Largest expense accounts'
      }
      legend={groupsPresent.map((s) => ({ label: s.label, color: s.color }))}
      height={300}
      state={breakdown}
      isEmpty={rows.length === 0}
      emptyMessage="No expenses have been posted for this period."
      table={{
        caption: 'Expenses by account',
        rows,
        rowKey: (r) => r.key,
        columns: [
          { key: 'name', header: 'Account' },
          { key: 'group', header: 'Group', cell: (r) => r.groupLabel },
          { key: 'amount', header: 'Amount', numeric: true, cell: (r) => formatMoney(r.amountCents) },
          { key: 'share', header: 'Share', numeric: true, cell: (r) => formatPercent(r.share) },
        ],
      }}
    >
      <ExpenseBreakdownChart rows={rows} />
    </ChartCard>
  );
}

export function CashFlowCard() {
  const trends = useDashboardTrends(12);
  const points = trends.data?.points ?? [];
  return (
    <ChartCard<TrendPoint>
      title="Cash flow"
      subtitle="Operating account receipts, disbursements and month-end balance"
      legend={[
        { label: CASH_SERIES.cashIn.label, color: CASH_SERIES.cashIn.color },
        { label: CASH_SERIES.cashOut.label, color: CASH_SERIES.cashOut.color },
        { label: CASH_SERIES.endingCash.label, color: CASH_SERIES.endingCash.color, shape: 'line' },
      ]}
      state={trends}
      isEmpty={points.length === 0}
      table={{
        caption: 'Monthly cash flow',
        rows: points,
        rowKey: (r) => r.month,
        columns: [
          { key: 'month', header: 'Month', cell: monthCell },
          { key: 'in', header: 'Cash in', numeric: true, cell: (r) => formatMoney(r.cashIn) },
          { key: 'out', header: 'Cash out', numeric: true, cell: (r) => formatMoney(r.cashOut) },
          { key: 'net', header: 'Net', numeric: true, cell: (r) => formatMoney(r.cashIn - r.cashOut) },
          { key: 'end', header: 'Ending balance', numeric: true, cell: (r) => <strong>{formatMoney(r.endingCash)}</strong> },
        ],
      }}
    >
      <CashFlowChart points={points} />
    </ChartCard>
  );
}
