import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TrendPoint } from '@/types';
import { formatCompactCurrency, formatMoney } from '@/utils/format';
import { ChartTooltip } from './ChartTooltip';
import { axisProps, CHART, SERIES } from './chartTheme';

export const CASH_SERIES = {
  cashIn: { label: 'Cash in', color: SERIES.blue },
  cashOut: { label: 'Cash out', color: SERIES.copper },
  endingCash: { label: 'Ending balance', color: SERIES.plum },
} as const;

/**
 * Monthly cash receipts and disbursements through the operating account,
 * with the month-end balance. All three share one dollar axis.
 */
export function CashFlowChart({ points }: { points: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%" barGap={2}>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" {...axisProps} tickFormatter={(v: string, i: number) => (points[i]?.closed === false ? `${v} (MTD)` : v)} />
        <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => formatCompactCurrency(v)} />
        <Tooltip
          cursor={{ fill: CHART.cursor }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as TrendPoint | undefined) : undefined;
            if (!p) return null;
            const net = p.cashIn - p.cashOut;
            return (
              <ChartTooltip
                title={`${p.label} ${p.month.slice(0, 4)}${p.closed ? '' : ' · month to date'}`}
                rows={[
                  { label: CASH_SERIES.cashIn.label, value: formatMoney(p.cashIn), color: CASH_SERIES.cashIn.color },
                  { label: CASH_SERIES.cashOut.label, value: formatMoney(p.cashOut), color: CASH_SERIES.cashOut.color },
                  { label: 'Net cash flow', value: `${net >= 0 ? '+' : '−'}${formatMoney(Math.abs(net))}` },
                  { label: CASH_SERIES.endingCash.label, value: formatMoney(p.endingCash), color: CASH_SERIES.endingCash.color, emphasis: true },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="cashIn" name="Cash in" fill={CASH_SERIES.cashIn.color} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
        <Bar dataKey="cashOut" name="Cash out" fill={CASH_SERIES.cashOut.color} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
        <Line
          dataKey="endingCash"
          name="Ending balance"
          type="monotone"
          stroke={CASH_SERIES.endingCash.color}
          strokeWidth={2}
          dot={{ r: 4, fill: CASH_SERIES.endingCash.color, stroke: CHART.surface, strokeWidth: 2 }}
          activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
