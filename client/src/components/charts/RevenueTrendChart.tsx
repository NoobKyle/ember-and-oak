import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TrendPoint } from '@/types';
import { computeDelta, formatCompactCurrency, formatMoney } from '@/utils/format';
import { ChartTooltip } from './ChartTooltip';
import { axisProps, CHART, SERIES } from './chartTheme';

interface Props {
  points: TrendPoint[];
  selectedMonth?: string;
}

/** Monthly revenue bars. The open month is drawn lighter and marked month-to-date. */
export function RevenueTrendChart({ points, selectedMonth }: Props) {
  const data = points.map((p, i) => ({ ...p, prior: points[i - 1]?.revenue ?? null }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" {...axisProps} tickFormatter={(v: string, i: number) => (data[i]?.closed === false ? `${v} (MTD)` : v)} />
        <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => formatCompactCurrency(v)} />
        <Tooltip
          cursor={{ fill: CHART.cursor }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
            if (!p) return null;
            const delta = computeDelta(p.revenue, p.prior, 'up');
            return (
              <ChartTooltip
                title={`${p.label} ${p.month.slice(0, 4)}${p.closed ? '' : ' · month to date'}`}
                rows={[
                  { label: 'Revenue', value: formatMoney(p.revenue), color: SERIES.copper, emphasis: true },
                  ...(delta ? [{ label: 'vs prior month', value: delta.label }] : []),
                ]}
                note={p.closed ? undefined : 'Open period: month not yet closed'}
              />
            );
          }}
        />
        <Bar dataKey="revenue" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
          {data.map((p) => (
            <Cell
              key={p.month}
              fill={SERIES.copper}
              fillOpacity={p.closed ? (selectedMonth && p.month !== selectedMonth ? 0.72 : 1) : 0.35}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
