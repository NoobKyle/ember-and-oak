import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ExpenseCategory } from '@/types';
import { formatCompactCurrency, formatMoney, formatPercent } from '@/utils/format';
import { ChartTooltip } from './ChartTooltip';
import { axisProps, CHART, EXPENSE_SERIES, toExpenseSeries } from './chartTheme';

export interface BreakdownRow {
  key: string;
  name: string;
  amountCents: number;
  share: number;
  color: string;
  groupLabel: string;
}

const MAX_ROWS = 9;

/** Largest accounts first; the long tail folds into "All other". */
export function toBreakdownRows(categories: ExpenseCategory[], totalCents: number): BreakdownRow[] {
  const series = (c: ExpenseCategory) => EXPENSE_SERIES.find((s) => s.key === toExpenseSeries(c.group))!;
  const top: BreakdownRow[] = categories.slice(0, MAX_ROWS).map((c) => ({
    key: c.code,
    name: c.name.replace(/^COGS – /, 'COGS: '),
    amountCents: c.amountCents,
    share: totalCents ? c.amountCents / totalCents : 0,
    color: series(c).color,
    groupLabel: series(c).label,
  }));
  const rest = categories.slice(MAX_ROWS);
  if (rest.length > 0) {
    const amount = rest.reduce((s, c) => s + c.amountCents, 0);
    top.push({
      key: 'other', name: `All other (${rest.length})`, amountCents: amount,
      share: totalCents ? amount / totalCents : 0, color: CHART.axis, groupLabel: 'Several groups',
    });
  }
  return top;
}

export function ExpenseBreakdownChart({ rows }: { rows: BreakdownRow[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="24%">
        <CartesianGrid horizontal={false} stroke={CHART.grid} />
        <XAxis type="number" {...axisProps} tickFormatter={(v: number) => formatCompactCurrency(v)} />
        <YAxis type="category" dataKey="name" {...axisProps} axisLine={false} width={156} interval={0} />
        <Tooltip
          cursor={{ fill: CHART.cursor }}
          content={({ active, payload }) => {
            const r = active ? (payload?.[0]?.payload as BreakdownRow | undefined) : undefined;
            if (!r) return null;
            return (
              <ChartTooltip
                title={r.name}
                rows={[
                  { label: r.groupLabel, value: formatMoney(r.amountCents), color: r.color, emphasis: true },
                  { label: 'Share of expenses', value: formatPercent(r.share) },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="amountCents" radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false}>
          {rows.map((r) => (
            <Cell key={r.key} fill={r.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
