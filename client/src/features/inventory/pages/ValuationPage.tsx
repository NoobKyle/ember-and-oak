import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { axisProps, CHART, SERIES } from '@/components/charts/chartTheme';
import { DataTable } from '@/components/data/DataTable';
import { Card } from '@/components/ui/Card';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useValuation } from '@/hooks/useInventory';
import { formatCompactCurrency, formatDay, formatMoney, formatMonthShort } from '@/utils/format';
import { SummaryStat, useBusinessDate } from '@/features/finance/components/common';
import { Link } from 'react-router';
import { categoryLabel, CATEGORY_LABELS, qty, TxnTypeBadge } from '../components/common';
import { ReconciliationCard } from '../components/ReconciliationCard';
import type { InventoryCategory, ValuationTxn } from '../types';

export function ValuationPage() {
  const today = useBusinessDate();
  const [asOf, setAsOf] = useState(today);
  const q = useValuation(asOf === today ? undefined : asOf);
  const [view, setView] = useState<'purchases' | 'adjustments'>('purchases');
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  const v = q.data;
  const cats = Object.keys(CATEGORY_LABELS).filter((c) => c !== 'CLEANING') as InventoryCategory[];
  return (
    <>
      <PageHeader title="Inventory valuation" subtitle="Weighted-average cost: after each delivery, unit cost = value on hand ÷ units on hand"
        actions={<Field label="As of" htmlFor="val-asof"><TextInput id="val-asof" type="date" max={today} min="2026-08-31" value={asOf} onChange={(e) => setAsOf(e.target.value || today)} /></Field>} />
      <div className="mb-4"><LearnPanel topic="inventoryValuation" /></div>
      {!v ? <Skeleton className="h-96 w-full" /> : (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2" title={`Value as of ${formatDay(v.asOf)}`}>
              <p className="text-3xl font-semibold tracking-tight text-ink"><Money cents={v.totalCents} /></p>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {v.byCategory.map((c) => <SummaryStat key={c.category} label={categoryLabel(c.category)}><Money cents={c.valueCents} /></SummaryStat>)}
              </dl>
            </Card>
            {v.reconciliation ? <ReconciliationCard r={v.reconciliation} /> : <Card title="Stock vs. general ledger"><p className="text-sm text-ink-muted">Reconciliation is shown for the current business date.</p></Card>}
          </div>

          <ChartCard className="mt-5" title="Inventory value, weekly" subtitle="Sunday counts since perpetual inventory began; the last point is the selected date" height={240} state={q} isEmpty={v.series.length === 0}
            table={{ caption: 'Inventory value by week', rows: v.series, rowKey: (r) => r.date, columns: [
              { key: 'd', header: 'Week ending', cell: (r) => formatDay(r.date) },
              { key: 'v', header: 'Value', numeric: true, cell: (r) => <Money cents={r.valueCents} /> },
            ] }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={v.series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => formatDay(d, 'short')} minTickGap={24} />
                <YAxis {...axisProps} axisLine={false} width={52} tickFormatter={(c: number) => formatCompactCurrency(c)} />
                <Tooltip cursor={{ stroke: CHART.axis, strokeWidth: 1 }} content={({ active, payload }) => {
                  const p = active ? (payload?.[0]?.payload as (typeof v.series)[number] | undefined) : undefined;
                  return p ? <ChartTooltip title={`Week ending ${formatDay(p.date)}`} rows={[{ label: 'Inventory value', value: formatMoney(p.valueCents), color: SERIES.copper, emphasis: true }]} /> : null;
                }} />
                <Line type="monotone" dataKey="valueCents" stroke={SERIES.copper} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: CHART.surface, strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <Card className="mt-5" flush title={<span className="inline-flex items-center gap-1">Cost of goods sold by month <LearnTip topic="cogs" /></span>} description="Usage at weighted average, by category, plus write-offs and count variances (5050)">
            <DataTable caption="COGS by month" rows={v.cogsByMonth} rowKey={(r) => r.month} dense columns={[
              { key: 'm', header: 'Month', cell: (r) => `${formatMonthShort(r.month)} ${r.month.slice(0, 4)}` },
              ...cats.map((c) => ({ key: c, header: CATEGORY_LABELS[c], numeric: true, cell: (r: (typeof v.cogsByMonth)[number]) => <Money cents={r.byCategory[c] ?? 0} decimals={false} /> })),
              { key: 's', header: 'Shrinkage', numeric: true, cell: (r) => <Money cents={r.shrinkCents} decimals={false} /> },
              { key: 't', header: 'Total COGS', numeric: true, cell: (r) => <Money cents={r.totalCents + r.shrinkCents} decimals={false} strong /> },
            ]} />
          </Card>

          <Card className="mt-5" flush>
            <div className="border-b border-line px-4 py-2.5">
              <Segmented label="History" value={view} onChange={setView} options={[{ value: 'purchases', label: `Purchase history (${v.purchases.length})` }, { value: 'adjustments', label: `Adjustment history (${v.adjustments.length})` }]} />
            </div>
            <HistoryTable rows={view === 'purchases' ? v.purchases : v.adjustments} />
          </Card>
        </>
      )}
    </>
  );
}

function HistoryTable({ rows }: { rows: ValuationTxn[] }) {
  return (
    <DataTable caption="Inventory history" rows={rows} rowKey={(t) => t.id} dense columns={[
      { key: 'd', header: 'Date', cell: (t) => formatDay(t.date, 'short') },
      { key: 't', header: 'Type', cell: (t) => <TxnTypeBadge type={t.type} /> },
      { key: 'm', header: 'Detail', cell: (t) => (
        <span className="block max-w-lg">
          {t.purchaseOrder ? <><Link className="tabular text-accent-strong hover:underline" to={`/vendors/orders/${t.purchaseOrder.id}`}>{t.purchaseOrder.poNumber}</Link> {t.purchaseOrder.vendor}</> : t.memo}
          <span className="block truncate text-xs text-ink-muted">{t.quantityLines.slice(0, 4).map((l) => `${l.name} ${l.qtyDelta > 0 ? '+' : l.qtyDelta < 0 ? '−' : ''}${l.qtyDelta ? qty(Math.abs(l.qtyDelta)) : ''}`).join(' · ')}{t.quantityLines.length > 4 ? ' …' : ''}</span>
        </span>
      ) },
      { key: 'b', header: 'By', cell: (t) => <span className="text-ink-muted">{t.by ?? '—'}</span> },
      { key: 'v', header: 'Value', numeric: true, cell: (t) => (t.valueCents ? <Money cents={t.valueCents} signed /> : '—') },
    ]} />
  );
}
