import { AlertTriangle, ClipboardList, FilePlus2, Inbox, PackageCheck, Receipt, ShoppingCart, Truck, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { axisProps, CHART, SERIES } from '@/components/charts/chartTheme';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useProcurementOverview } from '@/hooks/useProcurement';
import { formatCompactCurrency, formatDay, formatMoney } from '@/utils/format';
import { IssueBadge, PoLink, PoStatusBadge, VendorLink } from '../components/common';
import type { ProcurementOverview } from '../types';

export function ProcurementOverviewPage() {
  const q = useProcurementOverview();
  const o = q.data;
  return (
    <>
      <PageHeader title="Procurement" subtitle="Suppliers, purchase orders, deliveries, invoice matching and vendor payments"
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink to="/vendors/requests?new=1" icon={<FilePlus2 className="size-4" />}>Request a purchase</ButtonLink>
            <ButtonLink to="/vendors/orders/new" variant="primary" icon={<ShoppingCart className="size-4" />}>New purchase order</ButtonLink>
          </span>
        } />
      <div className="mb-4"><LearnPanel topic="procurement" /></div>
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!o ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard size="sm" icon={AlertTriangle} label="Invoices on hold" value={String(o.counts.exceptions)} footnote="Failed three-way match" href="/vendors/invoices?filter=EXCEPTION" />
            <KpiCard size="sm" icon={ClipboardList} label="Requests to review" value={String(o.counts.requestsToReview)} href="/vendors/requests" />
            <KpiCard size="sm" icon={ShoppingCart} label="POs to approve" value={String(o.counts.posToApprove)} href="/vendors/orders?status=SUBMITTED" />
            <KpiCard size="sm" icon={Truck} label="Open purchase orders" value={String(o.counts.openPos)} footnote={`${formatMoney(o.counts.openPoValueCents)} committed`} href="/vendors/orders?status=OPEN" />
            <KpiCard size="sm" icon={PackageCheck} label="Late deliveries" value={String(o.counts.lateDeliveries)} footnote={o.counts.lateDeliveries ? <span className="font-medium text-critical">Past expected date</span> : 'None'} href="/vendors/receiving" />
            <KpiCard size="sm" icon={Wallet} label="Payables outstanding" value={formatMoney(o.payables.outstandingCents)} href="/vendors/payments" />
            <KpiCard size="sm" icon={Receipt} label="Overdue to vendors" value={formatMoney(o.payables.overdueCents)} footnote={`${o.payables.overdueCount} invoice${o.payables.overdueCount === 1 ? '' : 's'}`} href="/vendors/payments" />
            <KpiCard size="sm" icon={Inbox} label="Due in 14 days" value={formatMoney(o.payables.dueSoonCents)} href="/vendors/payments" />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card title={<span className="inline-flex items-center gap-1">Invoices on hold <LearnTip topic="threeWayMatch" /></span>} description="Not approved until each difference is fixed or accepted" flush>
              {o.exceptions.length === 0 ? <EmptyState icon={Receipt} compact title="Every invoice matches" /> : (
                <ul className="divide-y divide-line">
                  {o.exceptions.map((x) => (
                    <li key={x.id}>
                      <Link to={`/vendors/invoices/${x.id}`} className="block px-4 py-2.5 hover:bg-surface-muted">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-ink">{x.vendor.name} <span className="tabular text-ink-muted">{x.billNumber}</span></span>
                          <Money cents={x.amountCents} />
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          {[...new Set(x.issues.map((i) => i.type))].map((t) => <IssueBadge key={t} type={t} />)}
                          <span className="truncate text-xs text-ink-muted">{x.issues[0]?.message}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Deliveries" description="Ordered and not yet fully received" flush action={<Link to="/vendors/receiving" className="text-xs font-medium text-accent-strong hover:underline">Receiving</Link>}>
              {o.deliveries.length === 0 ? <EmptyState icon={Truck} compact title="Nothing on order" /> : (
                <ul className="divide-y divide-line">
                  {o.deliveries.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="w-20 shrink-0"><PoLink {...d} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm text-ink">{d.vendor.name}</span><span className="block text-xs text-ink-muted">Expected {formatDay(d.expectedDate)}{d.isLate ? ` · ${d.daysLate} day${d.daysLate === 1 ? '' : 's'} late` : ''}</span></span>
                      <PoStatusBadge status={d.status} late={d.isLate} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <SpendChart o={o} state={q} className="lg:col-span-2" />
            <ConcentrationCard o={o} />
          </div>

          <Card className="mt-5" title={<span className="inline-flex items-center gap-1">Upcoming vendor payments <LearnTip topic="paymentTerms" /></span>} description="Overdue and due within 14 days" flush
            action={<Link to="/vendors/payments" className="text-xs font-medium text-accent-strong hover:underline">Pay vendors</Link>}>
            {o.upcomingPayments.length === 0 ? <EmptyState icon={Wallet} compact title="Nothing due" /> : (
              <ul className="divide-y divide-line">
                {o.upcomingPayments.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 px-4 py-2">
                    <span className={`w-24 shrink-0 text-xs tabular ${b.isOverdue ? 'font-medium text-critical' : 'text-ink-muted'}`}>{b.isOverdue ? `${b.daysPastDue}d overdue` : formatDay(b.dueDate, 'short')}</span>
                    <span className="min-w-0 flex-1 truncate text-sm"><VendorLink id={b.vendor.id} name={b.vendor.name} /> <span className="tabular text-ink-muted">{b.billNumber}</span></span>
                    <Money cents={b.balanceCents} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function SpendChart({ o, state, className }: { o: ProcurementOverview; state: Parameters<typeof ChartCard>[0]['state']; className?: string }) {
  const rows = o.spend.byVendor.map((v) => ({ ...v, share: o.spend.totalCents ? v.cents / o.spend.totalCents : 0 }));
  return (
    <ChartCard
      className={className}
      title="Spend by vendor"
      subtitle={`Approved invoices, ${formatDay(o.spend.from, 'short')} – ${formatDay(o.spend.to)} · ${formatCompactCurrency(o.spend.totalCents)} total`}
      height={Math.max(220, rows.length * 30)}
      state={state}
      isEmpty={rows.length === 0}
      table={{
        caption: 'Spend by vendor, last 12 months',
        rows,
        rowKey: (r) => r.id,
        columns: [
          { key: 'n', header: 'Vendor', cell: (r) => r.name },
          { key: 'c', header: 'Spend', numeric: true, cell: (r) => <Money cents={r.cents} decimals={false} /> },
          { key: 's', header: 'Share', numeric: true, cell: (r) => `${(r.share * 100).toFixed(1)}%` },
        ],
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="24%">
          <CartesianGrid horizontal={false} stroke={CHART.grid} />
          <XAxis type="number" {...axisProps} tickFormatter={(v: number) => formatCompactCurrency(v)} />
          <YAxis type="category" dataKey="name" {...axisProps} axisLine={false} width={170} interval={0} />
          <Tooltip
            cursor={{ fill: CHART.cursor }}
            content={({ active, payload }) => {
              const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
              if (!r) return null;
              return <ChartTooltip title={r.name} rows={[{ label: 'Spend', value: formatMoney(r.cents), color: SERIES.copper, emphasis: true }, { label: 'Share of spend', value: `${(r.share * 100).toFixed(1)}%` }]} />;
            }}
          />
          <Bar dataKey="cents" fill={SERIES.copper} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function ConcentrationCard({ o }: { o: ProcurementOverview }) {
  const c = o.concentration;
  const tone = c.level === 'HIGH' ? 'text-critical' : c.level === 'MODERATE' ? 'text-warning' : 'text-good';
  return (
    <Card title={<span className="inline-flex items-center gap-1">Supplier concentration <LearnTip topic="concentration" /></span>} description="Share of goods-supplier spend, last 12 months">
      {c.top ? (
        <>
          <p className="text-3xl font-semibold tracking-tight text-ink">{c.top.sharePct.toFixed(1)}%</p>
          <p className="text-sm text-ink-muted">of supplier spend goes to <VendorLink id={c.top.id} name={c.top.name} /></p>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Supplier spend</dt><dd><Money cents={c.totalCents} decimals={false} /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Concentration index (HHI)</dt><dd className="tabular">{c.hhi.toLocaleString()}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Risk level</dt><dd className={`inline-flex items-center gap-1 font-medium ${tone}`}>{c.level !== 'LOW' && <AlertTriangle className="size-3.5" aria-hidden />}{c.level.charAt(0) + c.level.slice(1).toLowerCase()}</dd></div>
          </dl>
          {c.flagged.length > 0 && (
            <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-xs text-ink">
              {c.flagged.map((f) => `${f.name} (${f.sharePct.toFixed(0)}%)`).join(', ')} {c.flagged.length === 1 ? 'is' : 'are'} above the 30% rule of thumb. Keep a qualified backup supplier and watch the contract dates.
            </p>
          )}
        </>
      ) : <EmptyState icon={Truck} compact title="No supplier spend yet" />}
    </Card>
  );
}
