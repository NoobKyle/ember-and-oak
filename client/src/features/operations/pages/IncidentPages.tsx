import { ArrowLeft, FileWarning, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useIncident, useIncidents } from '@/hooks/useOperations';
import { formatDay, humanize } from '@/utils/format';
import { MaintenanceStatusBadge } from '@/features/inventory/components/common';
import { DefRow, formatStamp, History, INCIDENT_CATEGORY_LABELS, IncidentLink, IncidentStatusBadge, SeverityTag } from '../components/common';
import { IncidentStatusDialog, InvestigationDialog, ReportIncidentDialog } from '../components/IncidentDialogs';

export function IncidentsPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<'OUTSTANDING' | 'CLOSED' | ''>('');
  const [reporting, setReporting] = useState(params.get('new') === '1');
  const category = params.get('category') ?? '';
  const list = useIncidents({ status: status || undefined, category: category || undefined });
  return (
    <>
      <PageHeader title="Incidents" subtitle="Injuries, food-safety events, customer issues, damage, equipment and cash events, each with corrective action and follow-up"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setReporting(true)}>Report incident</Button>} />
      <div className="mb-4"><LearnPanel topic="incidentDocumentation" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Status" value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, { value: 'OUTSTANDING', label: 'Open' }, { value: 'CLOSED', label: 'Closed' }]} />
          <SelectInput aria-label="Category" className="w-auto" value={category} onChange={(e) => { const n = new URLSearchParams(params); if (e.target.value) n.set('category', e.target.value); else n.delete('category'); setParams(n, { replace: true }); }}>
            <option value="">All categories</option>{Object.entries(INCIDENT_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </SelectInput>
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileWarning} compact title="No incidents" />}>
          {(rows) => (
            <DataTable caption="Incidents" rows={rows} rowKey={(i) => i.id} columns={[
              { key: 'n', header: 'Incident', cell: (i) => <IncidentLink id={i.id} number={i.number} title={i.title} /> },
              { key: 'd', header: 'When', cell: (i) => <span className="text-ink-muted">{formatStamp(i.occurredAt)}</span> },
              { key: 'c', header: 'Category', cell: (i) => INCIDENT_CATEGORY_LABELS[i.category] ?? humanize(i.category) },
              { key: 'v', header: 'Severity', cell: (i) => <SeverityTag severity={i.severity} /> },
              { key: 'p', header: 'People', cell: (i) => <span className="text-ink-muted">{i.peopleCount}{i.injured && <Badge tone="serious" className="ml-1.5">Injury</Badge>}</span> },
              { key: 'r', header: 'Reported by', cell: (i) => <span className="text-ink-muted">{i.reportedBy?.name ?? '—'}</span> },
              { key: 's', header: 'Status', cell: (i) => <IncidentStatusBadge status={i.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {reporting && <ReportIncidentDialog onClose={() => setReporting(false)} />}
    </>
  );
}

export function IncidentPage() {
  const { id = '' } = useParams();
  const q = useIncident(id);
  const [dialog, setDialog] = useState<'investigate' | 'status' | null>(null);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-80 w-full" />;
  const i = q.data;
  const closed = i.status === 'CLOSED';
  return (
    <>
      <Link to="/operations/incidents" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Incidents</Link>
      <PageHeader title={i.title} eyebrow={`${i.number} · ${INCIDENT_CATEGORY_LABELS[i.category] ?? humanize(i.category)}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><SeverityTag severity={i.severity} /><IncidentStatusBadge status={i.status} /><span className="text-ink-muted">{formatStamp(i.occurredAt)}{i.location ? ` · ${i.location}` : ''}</span></span>}
        actions={
          <span className="flex flex-wrap gap-2">
            {!closed && <Button onClick={() => setDialog('investigate')}>Investigation</Button>}
            <Button variant={closed ? 'secondary' : 'primary'} icon={<ShieldCheck className="size-4" />} onClick={() => setDialog('status')}>{closed ? 'Reopen' : 'Update status'}</Button>
          </span>
        } />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="What happened">
            <p className="whitespace-pre-line text-sm text-ink">{i.description}</p>
            {i.immediateAction && <p className="mt-3 text-sm"><span className="font-medium">Immediate action: </span>{i.immediateAction}</p>}
          </Card>
          <Card title="Investigation and corrective action">
            <dl className="space-y-3 text-sm">
              <div><dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Root cause</dt><dd className="mt-0.5 text-ink">{i.rootCause ?? <span className="text-ink-subtle">Not recorded yet</span>}</dd></div>
              <div><dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Corrective action</dt><dd className="mt-0.5 text-ink">{i.correctiveAction ?? <span className="text-ink-subtle">Not recorded yet</span>}</dd></div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Follow-up</dt>
                <dd className="mt-0.5 text-ink">
                  {i.followUpRequired ?? <span className="text-ink-subtle">None required</span>}
                  {i.followUpTask && (
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <Link className="tabular font-medium text-accent-strong hover:underline" to={`/operations/tasks?task=${i.followUpTask.id}`}>{i.followUpTask.number}</Link>
                      <StatusBadge status={i.followUpTask.status} />
                      <span className={i.followUpTask.isOverdue ? 'font-medium text-critical' : ''}>due {formatDay(i.followUpTask.dueDate, 'short')}</span>
                      {i.followUpTask.assignedTo && <span>· {i.followUpTask.assignedTo.name}</span>}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
            {i.closeBlocker && !closed && <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">To close: {i.closeBlocker.toLowerCase()}.</p>}
          </Card>
          <Card title="History"><History rows={i.history} /></Card>
        </div>
        <div className="space-y-5">
          <Card title="People involved" flush>
            {i.people.length === 0 ? <p className="px-4 py-3 text-sm text-ink-muted">No one recorded.</p> : (
              <ul className="divide-y divide-line">
                {i.people.map((p) => (
                  <li key={p.id} className="px-4 py-2 text-sm">
                    <span className="flex items-center justify-between gap-2">
                      {p.employee ? <Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/employees/${p.employee.id}`}>{p.employee.name}</Link> : <span className="font-medium text-ink">{p.name}</span>}
                      <span className="flex gap-1"><Badge>{humanize(p.role)}</Badge>{p.injured && <Badge tone="serious">Injured</Badge>}</span>
                    </span>
                    {p.notes && <span className="mt-0.5 block text-xs text-ink-muted">{p.notes}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Record">
            <dl className="space-y-1.5">
              <DefRow label="Reported">{formatDay(i.reportedOn)}{i.reportedBy ? ` by ${i.reportedBy.name}` : ''}</DefRow>
              <DefRow label="Insurer notified">{i.insuranceNotified ? 'Yes' : 'No'}</DefRow>
              {i.asset && <DefRow label="Equipment"><Link className="text-accent-strong hover:underline" to={`/inventory/assets/${i.asset.id}`}>{i.asset.assetTag} {i.asset.name}</Link></DefRow>}
              {i.maintenance && <DefRow label="Maintenance"><Link className="text-accent-strong hover:underline" to={`/operations/maintenance/${i.maintenance.id}`}>{i.maintenance.requestNumber ?? i.maintenance.title}</Link> <MaintenanceStatusBadge status={i.maintenance.status} /></DefRow>}
              {i.closedOn && <DefRow label="Closed">{formatDay(i.closedOn)}{i.closedBy ? ` by ${i.closedBy.name}` : ''}</DefRow>}
            </dl>
          </Card>
        </div>
      </div>
      {dialog === 'investigate' && <InvestigationDialog incident={i} onClose={() => setDialog(null)} />}
      {dialog === 'status' && <IncidentStatusDialog incident={i} onClose={() => setDialog(null)} />}
    </>
  );
}
