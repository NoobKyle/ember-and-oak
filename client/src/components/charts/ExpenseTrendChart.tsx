import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TrendPoint } from '@/types';
import { formatCompactCurrency, formatMoney } from '@/utils/format';
import { ChartTooltip } from './ChartTooltip';
import { axisProps, CHART, EXPENSE_SERIES } from './chartTheme';

export interface ExpenseTrendRow {
  month: string;
  label: string;
  cogs: number;
  payroll: number;
  occupancy: number;
  operating: number;
  other: number;
  total: number;
}

export function toExpenseRows(points: TrendPoint[]): ExpenseTrendRow[] {
  return points
    .filter((p) => p.closed)
    .map((p) => ({
      month: p.month,
      label: p.label,
      cogs: p.expenses.cogs,
      payroll: p.expenses.payroll,
      occupancy: p.expenses.occupancy,
      operating: p.expenses.operating,
      other: p.expenses.depreciation + p.expenses.interest,
      total: p.totalExpenses,
    }));
}

/** Stacked monthly expenses by group (closed months only: open months lack COGS and depreciation). */
export function ExpenseTrendChart({ rows }: { rows: ExpenseTrendRow[] }) {
  const last = EXPENSE_SERIES.length - 1;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => formatCompactCurrency(v)} />
        <Tooltip
          cursor={{ fill: CHART.cursor }}
          content={({ active, payload }) => {
            const r = active ? (payload?.[0]?.payload as ExpenseTrendRow | undefined) : undefined;
            if (!r) return null;
            return (
              <ChartTooltip
                title={`${r.label} ${r.month.slice(0, 4)}`}
                rows={[
                  ...[...EXPENSE_SERIES].reverse().map((s) => ({ label: s.label, value: formatMoney(r[s.key]), color: s.color })),
                  { label: 'Total', value: formatMoney(r.total), emphasis: true },
                ]}
              />
            );
          }}
        />
        {EXPENSE_SERIES.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId="expenses"
            fill={s.color}
            stroke={CHART.surface}
            strokeWidth={1}
            radius={i === last ? [4, 4, 0, 0] : 0}
            maxBarSize={36}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
