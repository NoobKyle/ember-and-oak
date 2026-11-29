import { ArrowLeft, CheckCircle2, Pause, Play, Plus, RotateCcw, ShieldCheck, UserCog, Wrench, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useEmployees } from '@/hooks/useHr';
import { useInventoryMutation, useMaintenanceList, useMaintenanceRecord } from '@/hooks/useInventory';
import { useVendors } from '@/hooks/useProcurement';
import { inventoryService } from '@/services/inventoryService';
import { formatDay, humanize } from '@/utils/format';
import { EntryLink, MutationError } from '@/features/finance/components/common';
import { CompleteMaintenanceDialog, NewMaintenanceDialog } from '@/features/inventory/components/AssetDialogs';
import { AssetLink, entryLabel, MAINTENANCE_LABELS, MaintenanceLink, MaintenanceStatusBadge, MaintenanceTypeBadge } from '@/features/inventory/components/common';
import type { MaintenanceDetail, MaintenanceMove, MaintenanceType } from '@/features/inventory/types';
import { DefRow, History, IncidentLink, PersonSelect, PRIORITY_TONE } from '../components/common';

const STEPS = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
const STATUS_FILTERS = [
  { value: 'OUTSTANDING', label: 'Outstanding' }, { value: 'WAITING_PARTS', label: 'Waiting for parts' }, { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' }, { value: '', label: 'All' },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]['value'];

export function MaintenancePage() {
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get('new') === '1');
  const initial = params.get('status');
  const [status, setStatus] = useState<StatusFilter | string>(initial ?? 'OUTSTANDING');
  const type = params.get('type') ?? '';
  const list = useMaintenanceList({ status: status || undefined, type: type || undefined });
  return (
    <>
      <PageHeader title="Maintenance" subtitle="Requests, repairs, preventive work, inspections and warranty claims · costs post to Repairs & Maintenance (6400) when resolved"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New request</Button>} />
      <div className="mb-4"><LearnPanel topic="maintenanceWorkflow" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Status" value={(STATUS_FILTERS.some((f) => f.value === status) ? status : '') as StatusFilter} onChange={setStatus} options={[...STATUS_FILTERS]} />
          <SelectInput aria-label="Type" className="w-auto" value={type} onChange={(e) => { const n = new URLSearchParams(params); if (e.target.value) n.set('type', e.target.value); else n.delete('type'); setParams(n, { replace: true }); }}>
            <option value="">All types</option>{(Object.keys(MAINTENANCE_LABELS) as MaintenanceType[]).map((t) => <option key={t} value={t}>{MAINTENANCE_LABELS[t]}</option>)}
          </SelectInput>
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Wrench} compact title="Nothing here" />}>
          {(rows) => (
            <DataTable caption="Maintenance requests" rows={rows} rowKey={(t) => t.id} columns={[
              { key: 'n', header: 'Request', cell: (t) => <span><span className="tabular mr-1.5 text-xs text-accent-strong">{t.requestNumber}</span><MaintenanceLink id={t.id} title={t.title} />{t.statusNote && <span className="block text-xs text-ink-muted">{t.statusNote}</span>}</span> },
              { key: 'a', header: 'Equipment', cell: (t) => (t.asset ? <AssetLink id={t.asset.id} assetTag={t.asset.assetTag} /> : <span className="text-ink-subtle">Building</span>) },
              { key: 'r', header: 'Reported', cell: (t) => <span className="text-ink-muted">{t.reportedOn ? formatDay(t.reportedOn, 'short') : '—'}{t.requestedBy && <span className="block text-xs">{t.requestedBy.name}</span>}</span> },
              { key: 'w', header: 'Assigned to', cell: (t) => <span className="text-ink-muted">{[t.vendor?.name, t.assignedTo?.name].filter(Boolean).join(' · ') || 'Unassigned'}</span> },
              { key: 'p', header: 'Priority', cell: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{humanize(t.priority)}</Badge> },
              { key: 'd', header: 'Due', cell: (t) => <span className={t.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(t.completedOn ?? t.dueDate, 'short')}{t.isOverdue && <span className="block text-xs">{t.daysOverdue} days overdue</span>}</span> },
              { key: 'c', header: 'Repair cost', numeric: true, cell: (t) => (t.costCents ? <Money cents={t.costCents} /> : t.costMethod === 'WARRANTY' ? <span className="text-xs">Warranty</span> : '—') },
              { key: 's', header: 'Status', cell: (t) => <span className="inline-flex flex-wrap gap-1"><MaintenanceStatusBadge status={t.status} /><MaintenanceTypeBadge type={t.type} /></span> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <NewMaintenanceDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function Stepper({ status }: { status: string }) {
  if (status === 'CANCELLED') return <Badge tone="neutral">Cancelled</Badge>;
  const at = status === 'WAITING_PARTS' ? STEPS.indexOf('IN_PROGRESS') : STEPS.indexOf(status as (typeof STEPS)[number]);
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs" aria-label="Request progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-1">
          <span className={`rounded-full px-2 py-0.5 ${i < at ? 'bg-good-soft text-good' : i === at ? 'bg-accent text-white' : 'bg-surface-muted text-ink-subtle'}`} aria-current={i === at ? 'step' : undefined}>
            {s === 'IN_PROGRESS' && status === 'WAITING_PARTS' ? 'Waiting for parts' : humanize(s)}
          </span>
          {i < STEPS.length - 1 && <span className="text-ink-subtle" aria-hidden>›</span>}
        </li>
      ))}
    </ol>
  );
}

const MOVE_META: Record<Exclude<MaintenanceMove, 'resolve'>, { label: string; icon: React.ReactNode }> = {
  assign: { label: 'Assign', icon: <UserCog className="size-4" /> },
  start: { label: 'Start work', icon: <Play className="size-4" /> },
  waitingParts: { label: 'Waiting for parts', icon: <Pause className="size-4" /> },
  close: { label: 'Confirm & close', icon: <ShieldCheck className="size-4" /> },
  reopen: { label: 'Reopen', icon: <RotateCcw className="size-4" /> },
  cancel: { label: 'Cancel', icon: <XCircle className="size-4" /> },
};

export function MaintenanceRecordPage() {
  const { id = '' } = useParams();
  const q = useMaintenanceRecord(id);
  const [resolving, setResolving] = useState(false);
  const [move, setMove] = useState<Exclude<MaintenanceMove, 'resolve'> | null>(null);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-80 w-full" />;
  const t = q.data;
  const canResolve = t.moves.includes('resolve');
  return (
    <>
      <Link to="/operations/maintenance" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Maintenance</Link>
      <PageHeader title={t.title} eyebrow={`${t.requestNumber ?? ''} · ${MAINTENANCE_LABELS[t.type]}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><MaintenanceStatusBadge status={t.status} /><Badge tone={PRIORITY_TONE[t.priority]}>{humanize(t.priority)} priority</Badge>{t.isOverdue && <Badge tone="critical">Overdue</Badge>}</span>}
        actions={
          <span className="flex flex-wrap gap-2">
            {t.moves.filter((m): m is Exclude<MaintenanceMove, 'resolve'> => m !== 'resolve').map((m) => <Button key={m} variant={m === 'close' ? 'primary' : 'secondary'} icon={MOVE_META[m].icon} onClick={() => setMove(m)}>{MOVE_META[m].label}</Button>)}
            {canResolve && <Button variant="primary" icon={<CheckCircle2 className="size-4" />} onClick={() => setResolving(true)}>Resolve</Button>}
          </span>
        } />
      <div className="mb-4"><Stepper status={t.status} /></div>
      {t.statusNote && <p className="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">{t.statusNote}</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Request">
            {t.description && <p className="text-sm text-ink">{t.description}</p>}
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <DefRow label="Request ID">{t.requestNumber ?? '—'}</DefRow>
              <DefRow label="Reported">{t.reportedOn ? `${formatDay(t.reportedOn)}${t.requestedBy ? ` by ${t.requestedBy.name}` : ''}` : '—'}</DefRow>
              <DefRow label="Due">{formatDay(t.dueDate)}</DefRow>
              <DefRow label="Repeats">{t.recurrence ? humanize(t.recurrence) : 'No'}</DefRow>
              <DefRow label="Resolved">{t.resolvedOn ? formatDay(t.resolvedOn) : '—'}</DefRow>
              <DefRow label="Closed">{t.closedOn ? `${formatDay(t.closedOn)}${t.closedBy ? ` by ${t.closedBy.name}` : ''}` : '—'}</DefRow>
              {t.type === 'INSPECTION' && <DefRow label="Inspection result">{t.inspectionResult ? humanize(t.inspectionResult) : '—'}</DefRow>}
              {t.type === 'WARRANTY_CLAIM' && <DefRow label="Claim">{`${t.claimStatus ? humanize(t.claimStatus) : '—'}${t.claimRef ? ` · ${t.claimRef}` : ''}`}</DefRow>}
            </dl>
            {t.resolution && <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-sm"><span className="font-medium">Resolution notes: </span>{t.resolution}</p>}
            {t.followUpOf && <p className="mt-3 text-sm text-ink-muted">Follow-up to <MaintenanceLink id={t.followUpOf.id} title={t.followUpOf.title} /></p>}
            {t.followUps.length > 0 && <p className="mt-3 text-sm text-ink-muted">Follow-up opened: {t.followUps.map((f) => <MaintenanceLink key={f.id} id={f.id} title={`${f.title} (due ${formatDay(f.dueDate, 'short')})`} />)}</p>}
            {t.incidents.length > 0 && <p className="mt-3 text-sm text-ink-muted">Related incident: {t.incidents.map((i) => <IncidentLink key={i.id} id={i.id} number={i.number} title={i.title} />)}</p>}
          </Card>
          <Card title="History"><History rows={t.history} /></Card>
        </div>
        <div className="space-y-5">
          <Card title="Equipment">
            {t.asset ? (
              <div className="text-sm">
                <AssetLink id={t.asset.id} assetTag={t.asset.assetTag} name={t.asset.name} />
                <p className="mt-1 text-ink-muted"><StatusBadge status={t.asset.status} /> · {t.asset.warrantyExpiresOn ? `${t.asset.warrantyActive ? 'Warranty until' : 'Warranty expired'} ${formatDay(t.asset.warrantyExpiresOn)}` : 'No warranty on record'}</p>
              </div>
            ) : <p className="text-sm text-ink-muted">Building / general</p>}
          </Card>
          <Card title="Assigned to">
            <dl className="space-y-1.5">
              <DefRow label="Vendor">{t.vendor ? <Link className="text-accent-strong hover:underline" to={`/vendors/${t.vendor.id}`}>{t.vendor.name}</Link> : '—'}</DefRow>
              <DefRow label="Technician">{t.assignedTo?.name ?? '—'}</DefRow>
            </dl>
          </Card>
          <Card title="Cost & finance">
            <dl className="space-y-1.5">
              <DefRow label="Repair cost">{t.costCents ? <Money cents={t.costCents} /> : t.costMethod === 'WARRANTY' ? 'Covered by warranty' : '—'}</DefRow>
              {t.recoveredCents ? <DefRow label="Warranty value"><Money cents={t.recoveredCents} /></DefRow> : null}
              {t.bill && <DefRow label="Vendor invoice"><Link className="tabular text-accent-strong hover:underline" to={`/finance/payables/${t.bill.id}`}>{t.bill.billNumber}</Link> <StatusBadge status={t.bill.status} /></DefRow>}
              {t.entry && <DefRow label="Journal entry"><EntryLink id={t.entry.id} number={entryLabel(t.entry.entryNumber)} /></DefRow>}
            </dl>
            {t.bill?.status === 'DRAFT' && <p className="mt-2 text-xs text-ink-muted">Approve the invoice in Payables to post Dr 6400 Repairs & Maintenance / Cr Accounts Payable.</p>}
          </Card>
        </div>
      </div>
      {resolving && <CompleteMaintenanceDialog task={t} onClose={() => setResolving(false)} />}
      {move && <MoveDialog task={t} move={move} onClose={() => setMove(null)} />}
    </>
  );
}

function MoveDialog({ task, move, onClose }: { task: MaintenanceDetail; move: Exclude<MaintenanceMove, 'resolve'>; onClose: () => void }) {
  const vendors = useVendors({ status: 'ACTIVE' });
  const people = useEmployees({ status: 'ACTIVE' });
  const [vendorId, setVendorId] = useState(task.vendor?.id ?? '');
  const [techId, setTechId] = useState(task.assignedTo?.id ?? '');
  const [actor, setActor] = useState('');
  const [note, setNote] = useState('');
  const run = useInventoryMutation(() => inventoryService.transitionMaintenance(task.id, {
    action: move, note: note || null, ...(move === 'assign' && { vendorId: vendorId || null, assignedEmployeeId: techId || null }), ...(move === 'close' && { actorEmployeeId: actor }),
  }));
  const disabled = (move === 'assign' && !vendorId && !techId) || (move === 'waitingParts' && note.trim().length < 3) || (move === 'close' && !actor);
  const titles = { assign: 'Assign the request', start: 'Start work', waitingParts: 'Waiting for parts', close: 'Confirm the fix and close', reopen: 'Reopen the request', cancel: 'Cancel the request' };
  return (
    <Dialog open onClose={onClose} title={titles[move]} description={move === 'close' ? 'A manager confirms the repair held before the request is closed.' : undefined}
      footer={<><Button onClick={onClose}>Back</Button><Button variant={move === 'cancel' ? 'danger' : 'primary'} disabled={disabled} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>{MOVE_META[move].label}</Button></>}>
      {move === 'assign' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Service vendor" htmlFor="mv-v"><SelectInput id="mv-v" value={vendorId} onChange={(e) => setVendorId(e.target.value)}><option value="">— none</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</SelectInput></Field>
          <Field label="In-house technician" htmlFor="mv-t"><SelectInput id="mv-t" value={techId} onChange={(e) => setTechId(e.target.value)}><option value="">— none</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field>
        </div>
      )}
      {move === 'close' && <PersonSelect id="mv-a" label="Closed by" value={actor} onChange={setActor} managersOnly />}
      {move !== 'start' && (
        <Field className="mt-3" label={move === 'waitingParts' ? 'Which part, from whom, and when it is due' : 'Note'} htmlFor="mv-n">
          <TextInput id="mv-n" value={note} onChange={(e) => setNote(e.target.value)} placeholder={move === 'waitingParts' ? 'Gasket #G-2271 from Lone Star Restaurant Supply, ETA Dec 2' : ''} />
        </Field>
      )}
      {move === 'start' && <p className="text-sm text-ink-muted">Marks the request in progress{task.vendor ? ` with ${task.vendor.name}` : ''}{task.assignedTo ? ` (${task.assignedTo.name})` : ''}.</p>}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
