import { AlertTriangle, Boxes, ClipboardPlus, Landmark, PackageSearch, Plus, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { axisProps, CHART, SERIES } from '@/components/charts/chartTheme';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useInventoryOverview } from '@/hooks/useInventory';
import { formatCompactCurrency, formatDay, formatMoney } from '@/utils/format';
import { AlertBadge, categoryLabel, TxnTypeBadge } from '../components/common';
import { ReconciliationCard } from '../components/ReconciliationCard';
import { TransactionDialog } from '../components/StockDialogs';
import type { InventoryOverview } from '../types';

export function InventoryOverviewPage() {
  const q = useInventoryOverview();
  const o = q.data;
  const [recording, setRecording] = useState(false);
  return (
    <>
      <PageHeader title="Inventory & assets" subtitle="Consumable stock at weighted-average cost, and the equipment the cafe runs on"
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink to="/operations/maintenance?new=1" icon={<Wrench className="size-4" />}>Log maintenance</ButtonLink>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setRecording(true)}>Record stock</Button>
          </span>
        } />
      <div className="mb-4"><LearnPanel topic="inventoryVsFixedAssets" /></div>
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!o ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard size="sm" icon={Boxes} label="Inventory value" value={formatMoney(o.inventoryValueCents)} footnote={`${o.itemCount - o.expensedItemCount} stocked items · weighted average`} href="/inventory/valuation" />
            <KpiCard size="sm" icon={PackageSearch} label="Items to reorder" value={String(o.needsReorder)} footnote={o.needsReorder ? <span className="font-medium text-critical">At or below reorder point</span> : 'All above reorder point'} href="/inventory/alerts" />
            <KpiCard size="sm" icon={Landmark} label="Asset book value" value={formatMoney(o.assets.bookValueCents)} footnote={`${o.assets.count} assets · ${formatMoney(o.assets.monthlyDepreciationCents)}/mo depreciation`} href="/inventory/assets" />
            <KpiCard size="sm" icon={Wrench} label="Open maintenance" value={String(o.maintenance.open)} footnote={o.maintenance.overdue ? <span className="font-medium text-critical">{o.maintenance.overdue} overdue</span> : 'None overdue'} href="/operations/maintenance" />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Needs attention" description="Stock alerts computed from on-hand balances and recent movements" flush
              action={<Link to="/inventory/alerts" className="text-xs font-medium text-accent-strong hover:underline">All alerts</Link>}>
              {o.topAlerts.length === 0 ? <EmptyState icon={AlertTriangle} compact title="No stock alerts" /> : (
                <ul className="divide-y divide-line">
                  {o.topAlerts.map((a) => (
                    <li key={a.id}>
                      <Link to={a.type === 'DISCREPANCY' || a.type === 'REORDER' ? '/inventory/alerts' : `/inventory/items/${a.item.id}`} className="block px-4 py-2.5 hover:bg-surface-muted">
                        <span className="flex flex-wrap items-center gap-2"><AlertBadge type={a.type} severity={a.severity} /><span className="text-sm font-medium text-ink">{a.title}</span></span>
                        <span className="mt-0.5 block text-xs text-ink-muted">{a.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <ReconciliationCard r={o.reconciliation} />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <CategoryChart o={o} state={q} className="lg:col-span-2" />
            <Card title="Recent stock activity" flush action={<Link to="/inventory/transactions" className="text-xs font-medium text-accent-strong hover:underline">History</Link>}>
              <ul className="divide-y divide-line">
                {o.recent.map((t) => (
                  <li key={t.id} className="px-4 py-2">
                    <span className="flex items-center justify-between gap-2"><TxnTypeBadge type={t.type} />{t.valueCents !== 0 && <Money cents={t.valueCents} signed className="text-xs" />}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-muted">{formatDay(t.date, 'short')} · {t.memo}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <Card title={<span className="inline-flex items-center gap-1">Cost of goods sold <LearnTip topic="cogs" /></span>}>
              <p className="text-sm text-ink-muted">Each usage, write-off and count posts its own entry: stock leaves Inventory (1200) at weighted average and lands in the matching COGS account. Purchases debit Inventory, never an expense, so nothing is counted twice.</p>
              <ButtonLink className="mt-3" to="/inventory/valuation" icon={<ClipboardPlus className="size-4" />}>Valuation & COGS by month</ButtonLink>
            </Card>
            <Card title={<span className="inline-flex items-center gap-1">Fixed assets <LearnTip topic="bookValue" /></span>}>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-ink-muted">Cost</dt><dd><Money cents={o.assets.costCents} /></dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Accumulated depreciation</dt><dd><Money cents={-o.assets.accumulatedCents} signed /></dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 font-medium"><dt>Book value</dt><dd><Money cents={o.assets.bookValueCents} /></dd></div>
              </dl>
            </Card>
          </div>
        </>
      )}
      {recording && <TransactionDialog onClose={() => setRecording(false)} />}
    </>
  );
}

function CategoryChart({ o, state, className }: { o: InventoryOverview; state: Parameters<typeof ChartCard>[0]['state']; className?: string }) {
  const rows = o.byCategory.map((c) => ({ ...c, label: categoryLabel(c.category), share: o.inventoryValueCents ? c.valueCents / o.inventoryValueCents : 0 }));
  return (
    <ChartCard className={className} title="Inventory value by category" subtitle={`${formatMoney(o.inventoryValueCents)} on hand at weighted-average cost · cleaning supplies are expensed`}
      height={rows.length * 34 + 20} state={state} isEmpty={rows.length === 0}
      table={{ caption: 'Inventory value by category', rows, rowKey: (r) => r.category, columns: [
        { key: 'c', header: 'Category', cell: (r) => r.label },
        { key: 'v', header: 'Value', numeric: true, cell: (r) => <Money cents={r.valueCents} /> },
        { key: 's', header: 'Share', numeric: true, cell: (r) => `${(r.share * 100).toFixed(1)}%` },
      ] }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke={CHART.grid} />
          <XAxis type="number" {...axisProps} tickFormatter={(v: number) => formatCompactCurrency(v)} />
          <YAxis type="category" dataKey="label" {...axisProps} axisLine={false} width={130} interval={0} />
          <Tooltip cursor={{ fill: CHART.cursor }} content={({ active, payload }) => {
            const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
            if (!r) return null;
            return <ChartTooltip title={r.label} rows={[{ label: 'Value', value: formatMoney(r.valueCents), color: SERIES.copper, emphasis: true }, { label: 'Share', value: `${(r.share * 100).toFixed(1)}%` }]} />;
          }} />
          <Bar dataKey="valueCents" fill={SERIES.copper} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
