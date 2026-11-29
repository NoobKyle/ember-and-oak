import { ASSET_CATEGORIES } from '@ember/shared';
import { ArrowLeft, Landmark, Pencil, Plus, Search, ShieldCheck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDepreciation } from '@/hooks/useFinance';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { useAsset, useAssets, useInventoryMutation } from '@/hooks/useInventory';
import { financeService } from '@/services/financeService';
import { formatDay, formatMonthShort, humanize } from '@/utils/format';
import { EntryLink, MutationError, SummaryStat, useBusinessDate } from '@/features/finance/components/common';
import { AssetLink, assetCategoryLabel, entryLabel, MaintenanceLink, MaintenanceStatusBadge, MaintenanceTypeBadge } from '../components/common';
import { EditAssetDialog, NewAssetDialog, NewMaintenanceDialog } from '../components/AssetDialogs';

const monthLabel = (m: string) => `${formatMonthShort(m)} ${m.slice(0, 4)}`;

function Warranty({ date, daysLeft }: { date: string | null; daysLeft: number | null }) {
  if (!date || daysLeft === null) return <span className="text-ink-subtle">—</span>;
  if (daysLeft < 0) return <span className="text-ink-muted">Expired {formatDay(date, 'short')}</span>;
  return <span className={daysLeft <= 60 ? 'font-medium text-warning' : ''}>{formatDay(date, 'short')}<span className="block text-xs text-ink-muted">{daysLeft} days left</span></span>;
}

// ── Register ───────────────────────────────────────────────────────────────

export function AssetsPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const q = useDebouncedValue(text.trim(), 200);
  const category = params.get('category') ?? '';
  const status = params.get('status') ?? '';
  const assets = useAssets({ q: q || undefined, category: category || undefined, status: status || undefined });
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const totals = (assets.data ?? []).reduce((s, a) => ({ cost: s.cost + a.costCents, acc: s.acc + a.accumulatedCents, monthly: s.monthly + a.monthlyCents }), { cost: 0, acc: 0, monthly: 0 });
  return (
    <>
      <PageHeader title="Fixed asset register" subtitle="Equipment, furniture and technology, depreciated straight-line"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Add asset</Button>} />
      <div className="mb-4"><LearnPanel topic="inventoryVsFixedAssets" /></div>
      <Card>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <SummaryStat label="Cost">{<Money cents={totals.cost} />}</SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Accumulated depreciation <LearnTip topic="accumulatedDepreciation" /></span>}><Money cents={-totals.acc} signed /></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Book value <LearnTip topic="bookValue" /></span>}><Money cents={totals.cost - totals.acc} /></SummaryStat>
          <SummaryStat label="Next month’s depreciation"><Money cents={totals.monthly} /></SummaryStat>
        </dl>
      </Card>
      <Card className="mt-5" flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
            <TextInput aria-label="Search assets" placeholder="Name, tag, serial or location" value={text} onChange={(e) => setText(e.target.value)} className="pl-8" />
          </div>
          <SelectInput aria-label="Category" className="w-auto" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>{ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{assetCategoryLabel(c)}</option>)}
          </SelectInput>
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All statuses</option>{['IN_SERVICE', 'UNDER_REPAIR', 'RETIRED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </SelectInput>
        </div>
        <QueryState query={assets} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Landmark} compact title="No assets match" />}>
          {(rows) => (
            <DataTable caption="Fixed assets" rows={rows} rowKey={(a) => a.id} columns={[
              { key: 'a', header: 'Asset', cell: (a) => <span><AssetLink id={a.id} assetTag={a.assetTag} name={a.name} /><span className="block text-xs text-ink-muted">{assetCategoryLabel(a.category)} · {a.location ?? '—'}</span></span> },
              { key: 'p', header: 'Purchased', cell: (a) => formatDay(a.purchaseDate, 'short') },
              { key: 'c', header: 'Cost', numeric: true, cell: (a) => <Money cents={a.costCents} decimals={false} /> },
              { key: 'd', header: 'Accum. depr.', numeric: true, cell: (a) => <Money cents={a.accumulatedCents} decimals={false} /> },
              { key: 'b', header: 'Book value', numeric: true, cell: (a) => <span><Money cents={a.bookValueCents} decimals={false} /><span className="block text-xs text-ink-muted">{a.fullyDepreciated ? 'fully depreciated' : `${a.monthsRemaining} mo left`}</span></span> },
              { key: 'w', header: 'Warranty', cell: (a) => <Warranty date={a.warrantyExpiresOn} daysLeft={a.warrantyDaysLeft} /> },
              { key: 'k', header: 'Condition', cell: (a) => humanize(a.condition) },
              { key: 's', header: 'Status', cell: (a) => <span className="inline-flex flex-wrap gap-1"><StatusBadge status={a.status} />{a.openMaintenance > 0 && <Badge tone="warning"><Wrench className="size-3" aria-hidden />{a.openMaintenance}</Badge>}</span> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <NewAssetDialog onClose={() => setCreating(false)} />}
    </>
  );
}

// ── Asset detail ───────────────────────────────────────────────────────────

export function AssetPage() {
  const { id = '' } = useParams();
  const q = useAsset(id);
  const [dialog, setDialog] = useState<'edit' | 'maintenance' | null>(null);
  const [tab, setTab] = useState<'schedule' | 'maintenance' | 'log' | 'incidents'>('schedule');
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  const a = q.data;
  return (
    <>
      <Link to="/inventory/assets" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Fixed assets</Link>
      <PageHeader title={a.name} eyebrow={`${a.assetTag} · ${assetCategoryLabel(a.category)}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={a.status} /><span>{humanize(a.condition)} condition · {a.location}</span>{a.warrantyActive && <Badge tone="good"><ShieldCheck className="size-3" aria-hidden />Under warranty</Badge>}</span>}
        actions={
          <span className="flex flex-wrap gap-2">
            <Button icon={<Wrench className="size-4" />} onClick={() => setDialog('maintenance')}>Log maintenance</Button>
            <Button variant="primary" icon={<Pencil className="size-4" />} onClick={() => setDialog('edit')}>Edit / depreciation</Button>
          </span>
        } />
      <Card>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <SummaryStat label="Purchase cost"><Money cents={a.costCents} /></SummaryStat>
          <SummaryStat label="Salvage value"><Money cents={a.salvageCents} /></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Useful life <LearnTip topic="usefulLife" /></span>}>{a.usefulLifeMonths} months<span className="block text-xs font-normal text-ink-muted">{a.monthsPosted} posted · {a.monthsRemaining} left</span></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Accumulated <LearnTip topic="accumulatedDepreciation" /></span>}><Money cents={a.accumulatedCents} /></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Book value <LearnTip topic="bookValue" /></span>}><Money cents={a.bookValueCents} /></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Next month <LearnTip topic="straightLine" /></span>}><Money cents={a.nextMonthCents} /></SummaryStat>
        </dl>
      </Card>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Details" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ['Make / model', [a.make, a.model].filter(Boolean).join(' ') || '—'],
              ['Serial number', a.serialNumber ?? '—'],
              ['Purchased', formatDay(a.purchaseDate)],
              ['Depreciation starts', `${formatDay(a.depreciationStart)} · straight-line`],
              ['Warranty', a.warrantyExpiresOn ? `${a.warrantyActive ? 'Until' : 'Expired'} ${formatDay(a.warrantyExpiresOn)}` : 'None on record'],
              ['Ledger account', a.account ? `${a.account.code} ${a.account.name}` : '—'],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line pb-1.5"><dt className="text-ink-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}
          </dl>
          {a.notes && <p className="mt-3 text-sm text-ink-muted">{a.notes}</p>}
        </Card>
        <Card title="Purchase & service">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-ink-muted">Supplier</dt><dd>{a.vendor ? <Link className="text-accent-strong hover:underline" to={`/vendors/${a.vendor.id}`}>{a.vendor.name}</Link> : '—'}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-ink-muted">Purchase invoice</dt><dd>{a.bill ? <Link className="tabular text-accent-strong hover:underline" to={`/finance/payables/${a.bill.id}`}>{a.bill.billNumber}</Link> : '—'}{a.bill && <span className="ml-1"><StatusBadge status={a.bill.status} /></span>}</dd></div>
            {a.loan && <div className="flex justify-between gap-2"><dt className="text-ink-muted">Financed by</dt><dd>{a.loan.lender}</dd></div>}
            <div className="flex justify-between gap-2"><dt className="text-ink-muted">Maintenance spend</dt><dd><Money cents={a.maintenanceCostCents} /></dd></div>
          </dl>
        </Card>
      </div>
      <Card className="mt-5" flush>
        <div className="border-b border-line px-4 py-2.5">
          <Segmented label="Asset section" value={tab} onChange={setTab} options={[
            { value: 'schedule', label: 'Depreciation schedule' }, { value: 'maintenance', label: `Maintenance (${a.maintenance.length})` },
            ...(a.readings.length ? [{ value: 'log' as const, label: 'Equipment log' }] : []), ...(a.incidents.length ? [{ value: 'incidents' as const, label: `Incidents (${a.incidents.length})` }] : []),
          ]} />
        </div>
        {tab === 'schedule' ? (
          <DataTable caption="Depreciation schedule" rows={a.schedule} rowKey={(r) => r.month} dense columns={[
            { key: 'm', header: 'Month', cell: (r) => monthLabel(r.month) },
            { key: 'a', header: 'Depreciation', numeric: true, cell: (r) => <Money cents={r.amountCents} /> },
            { key: 'c', header: 'Accumulated', numeric: true, cell: (r) => <Money cents={r.accumulatedCents} /> },
            { key: 'b', header: 'Book value', numeric: true, cell: (r) => <Money cents={r.bookValueCents} /> },
            { key: 's', header: 'Status', cell: (r) => (r.posted ? (r.entry ? <EntryLink id={r.entry.id} number={entryLabel(r.entry.entryNumber)} /> : <Badge tone="good">Posted</Badge>) : <span className="text-xs text-ink-subtle">Projected</span>) },
          ]} />
        ) : tab === 'log' ? (
          <DataTable caption="Equipment log readings" rows={a.readings} rowKey={(r) => `${r.runId}-${r.label}`} dense columns={[
            { key: 'd', header: 'Date', cell: (r) => <Link className="text-accent-strong hover:underline" to={`/operations/checklists/${r.runId}`}>{formatDay(r.date, 'short')}</Link> },
            { key: 'l', header: 'Reading', cell: (r) => r.label },
            { key: 'v', header: 'Value', numeric: true, cell: (r) => <span className={r.outOfRange ? 'font-medium text-critical' : ''}>{r.value}{r.unit}</span> },
            { key: 'r', header: 'Range', cell: (r) => <span className="text-xs text-ink-muted">{r.min ?? '–'} to {r.max ?? '–'}{r.unit}</span> },
            { key: 'n', header: 'Note', cell: (r) => <span className="text-xs text-ink-muted">{r.outOfRange && <Badge tone="critical" className="mr-1">Out of range</Badge>}{r.note}</span> },
          ]} />
        ) : tab === 'incidents' ? (
          <DataTable caption="Incidents involving this asset" rows={a.incidents} rowKey={(i) => i.id} columns={[
            { key: 'n', header: 'Incident', cell: (i) => <Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/operations/incidents/${i.id}`}><span className="tabular mr-1.5 text-accent-strong">{i.number}</span>{i.title}</Link> },
            { key: 'd', header: 'Date', cell: (i) => formatDay(i.occurredAt.slice(0, 10), 'short') },
            { key: 'v', header: 'Severity', cell: (i) => humanize(i.severity) },
            { key: 's', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
          ]} />
        ) : (
          <DataTable caption="Maintenance history" rows={a.maintenance} rowKey={(t) => t.id} empty={<EmptyState icon={Wrench} compact title="No maintenance recorded" />} columns={[
            { key: 'd', header: 'Due / done', cell: (t) => formatDay(t.completedOn ?? t.dueDate, 'short') },
            { key: 'y', header: 'Type', cell: (t) => <MaintenanceTypeBadge type={t.type} /> },
            { key: 't', header: 'Work', cell: (t) => <MaintenanceLink id={t.id} title={t.title} /> },
            { key: 'v', header: 'Provider', cell: (t) => t.vendor?.name ?? 'In-house' },
            { key: 'c', header: 'Cost', numeric: true, cell: (t) => (t.costCents ? <Money cents={t.costCents} /> : t.costMethod === 'WARRANTY' ? 'Warranty' : '—') },
            { key: 's', header: 'Status', cell: (t) => <MaintenanceStatusBadge status={t.status} /> },
          ]} />
        )}
      </Card>
      {dialog === 'edit' && <EditAssetDialog asset={a} onClose={() => setDialog(null)} />}
      {dialog === 'maintenance' && <NewMaintenanceDialog assetId={a.id} onClose={() => setDialog(null)} />}
    </>
  );
}

// ── Depreciation (all assets) ──────────────────────────────────────────────

export function DepreciationPage() {
  const today = useBusinessDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const q = useDepreciation(month);
  const run = useInventoryMutation(() => financeService.runDepreciation(month));
  return (
    <>
      <PageHeader title="Depreciation" subtitle="Straight-line, one entry per month: Dr 6900 Depreciation & amortization / Cr 1590 Accumulated depreciation"
        actions={
          <span className="flex flex-wrap items-end gap-2">
            <TextInput aria-label="Month" type="month" value={month} max={today.slice(0, 7)} onChange={(e) => setMonth(e.target.value || today.slice(0, 7))} className="w-40" />
            <Button variant="primary" loading={run.isPending} disabled={!q.data?.totals.monthlyCents} onClick={() => run.mutate(undefined)}>Post {monthLabel(month)} depreciation</Button>
          </span>
        } />
      <div className="mb-4 grid gap-3 md:grid-cols-2"><LearnPanel topic="straightLine" /><LearnPanel topic="accumulatedDepreciation" /></div>
      <MutationError error={run.error} />
      {run.data && <p className="mb-3 text-sm font-medium text-good">Posted <EntryLink id={run.data.id} number={run.data.number} />.</p>}
      <QueryState query={q} loading={<Spinner />}>
        {(d) => (
          <>
            <Card>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <SummaryStat label="Cost">{<Money cents={d.totals.costCents} />}</SummaryStat>
                <SummaryStat label={`Accumulated through ${monthLabel(month)}`}><Money cents={d.totals.accumulatedCents} /></SummaryStat>
                <SummaryStat label="Book value"><Money cents={d.totals.bookValueCents} /></SummaryStat>
                <SummaryStat label={`Charge for ${monthLabel(month)}`}>{d.totals.monthlyCents ? <Money cents={d.totals.monthlyCents} /> : <span className="text-ink-muted">Posted</span>}</SummaryStat>
              </dl>
            </Card>
            <Card className="mt-5" flush>
              <DataTable caption="Depreciation by asset" rows={d.assets} rowKey={(r) => r.assetId} dense columns={[
                { key: 'a', header: 'Asset', cell: (r) => <AssetLink id={r.assetId} assetTag={r.assetTag} name={r.name} /> },
                { key: 'c', header: 'Cost', numeric: true, cell: (r) => <Money cents={r.costCents} decimals={false} /> },
                { key: 's', header: 'Salvage', numeric: true, cell: (r) => <Money cents={r.salvageCents} decimals={false} /> },
                { key: 'l', header: 'Life', numeric: true, cell: (r) => `${r.monthsDepreciated}/${r.usefulLifeMonths} mo` },
                { key: 'm', header: 'This month', numeric: true, cell: (r) => (r.monthlyCents ? <Money cents={r.monthlyCents} /> : '—') },
                { key: 'x', header: 'Accumulated', numeric: true, cell: (r) => <Money cents={r.accumulatedCents} decimals={false} /> },
                { key: 'b', header: 'Book value', numeric: true, cell: (r) => <Money cents={r.bookValueCents} decimals={false} /> },
              ]} />
            </Card>
          </>
        )}
      </QueryState>
    </>
  );
}
