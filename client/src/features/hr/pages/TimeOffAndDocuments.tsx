import { HR_DOCUMENT_TYPES, LEAVE_TYPES } from '@ember/shared';
import { ArrowLeft, FileText, Plane, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useEmployees, useHrDocument, useHrDocuments, useHrMutation, useLeave } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { formatDay, humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { EmployeeLink, MarkdownView } from '../components/common';
import type { LeaveRequest } from '../types';

// ── Time off ──────────────────────────────────────────────────────────────

export function TimeOffPage() {
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'all'>('PENDING');
  const q = useLeave({ status: filter === 'all' ? undefined : filter });
  const [deciding, setDeciding] = useState<{ request: LeaveRequest; decision: 'APPROVED' | 'DENIED' } | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Time off" subtitle="Requests and approvals" actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Record request</Button>} />
      <div className="mb-4"><LearnPanel topic="benefits" /></div>
      <Card flush>
        <div className="border-b border-line px-4 py-2.5">
          <Segmented label="Filter" value={filter} onChange={setFilter} options={[{ value: 'PENDING', label: 'Pending' }, { value: 'APPROVED', label: 'Approved' }, { value: 'all', label: 'All' }]} />
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Plane} compact title="No requests here" />}>
          {(rows) => (
            <DataTable caption="Time-off requests" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'e', header: 'Employee', cell: (r) => <span><EmployeeLink id={r.employee.id} name={r.employee.name} /><span className="block text-xs text-ink-muted">{r.employee.jobTitle}</span></span> },
              { key: 't', header: 'Type', cell: (r) => humanize(r.type) },
              { key: 'd', header: 'Dates', cell: (r) => <span className="whitespace-nowrap">{formatDay(r.startDate, 'short')}{r.endDate !== r.startDate ? ` – ${formatDay(r.endDate, 'short')}` : ''}<span className="block text-xs text-ink-muted">{r.hours} h{r.scheduledShifts ? ` · ${r.scheduledShifts} scheduled shift${r.scheduledShifts === 1 ? '' : 's'}` : ''}</span></span> },
              { key: 'r', header: 'Reason', cell: (r) => <span className="text-ink-muted">{r.reason}{r.decisionNote && <span className="block text-xs">Reply: {r.decisionNote}</span>}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { key: 'a', header: '', cell: (r) => (r.status === 'PENDING' ? (
                <span className="flex justify-end gap-1">
                  <Button className="h-7 text-xs" variant="primary" onClick={() => setDeciding({ request: r, decision: 'APPROVED' })}>Approve</Button>
                  <Button className="h-7 text-xs" onClick={() => setDeciding({ request: r, decision: 'DENIED' })}>Deny</Button>
                </span>
              ) : null) },
            ]} />
          )}
        </QueryState>
      </Card>
      {deciding && <DecisionDialog {...deciding} onClose={() => setDeciding(null)} />}
      {creating && <LeaveDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function DecisionDialog({ request, decision, onClose }: { request: LeaveRequest; decision: 'APPROVED' | 'DENIED'; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = useHrMutation(() => hrService.decideLeave(request.id, decision, note || undefined));
  return (
    <Dialog open onClose={onClose} title={`${decision === 'APPROVED' ? 'Approve' : 'Deny'} ${humanize(request.type).toLowerCase()} for ${request.employee.name}`}
      description={`${formatDay(request.startDate)}${request.endDate !== request.startDate ? ` – ${formatDay(request.endDate)}` : ''} · ${request.hours} h${request.scheduledShifts ? ` · overlaps ${request.scheduledShifts} scheduled shift(s); update the schedule after approving` : ''}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant={decision === 'APPROVED' ? 'primary' : 'danger'} disabled={decision === 'DENIED' && !note.trim()} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>{decision === 'APPROVED' ? 'Approve' : 'Deny'}</Button></>}>
      <Field label={decision === 'DENIED' ? 'Reason (shared with the employee)' : 'Note (optional)'} htmlFor="lv-note"><TextInput id="lv-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function LeaveDialog({ onClose }: { onClose: () => void }) {
  const employees = useEmployees({ status: 'ACTIVE' });
  const today = useBusinessDate();
  const [v, setV] = useState({ employeeId: '', type: 'VACATION', startDate: today, endDate: today, hours: 8, reason: '' });
  const run = useHrMutation(() => hrService.createLeave({ ...v, reason: v.reason || null }));
  return (
    <Dialog open onClose={onClose} title="Record time-off request" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!v.employeeId} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Employee" className="sm:col-span-2" htmlFor="lv-emp">
          <SelectInput id="lv-emp" value={v.employeeId} onChange={(e) => setV({ ...v, employeeId: e.target.value })}>
            <option value="">Choose…</option>{employees.data?.filter((e) => e.payType !== 'OWNER_DRAW').map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Type" htmlFor="lv-type"><SelectInput id="lv-type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{LEAVE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput></Field>
        <Field label="Hours" htmlFor="lv-hours"><TextInput id="lv-hours" type="number" min={1} value={v.hours} onChange={(e) => setV({ ...v, hours: Number(e.target.value) })} /></Field>
        <Field label="From" htmlFor="lv-from"><TextInput id="lv-from" type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} /></Field>
        <Field label="To" htmlFor="lv-to"><TextInput id="lv-to" type="date" value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} /></Field>
        <Field label="Reason" className="sm:col-span-2" htmlFor="lv-reason"><TextInput id="lv-reason" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

// ── Documents ─────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  EMPLOYMENT_AGREEMENT: 'Employment agreements', JOB_DESCRIPTION: 'Job descriptions', HANDBOOK: 'Handbook', HANDBOOK_ACK: 'Handbook acknowledgments',
  ONBOARDING: 'Onboarding', PERFORMANCE_REVIEW: 'Performance reviews', TRAINING: 'Training records', DISCIPLINARY: 'Disciplinary records',
};

export function HrDocumentsPage() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  const q = useHrDocuments({ type: type || undefined });
  const [filing, setFiling] = useState(false);
  return (
    <>
      <PageHeader title="HR documents" subtitle="Agreements, job descriptions, reviews, training and records (fictional)"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setFiling(true)}>File a document</Button>} />
      <Card flush>
        <div className="flex flex-wrap gap-1 border-b border-line px-4 py-2.5">
          {['', ...HR_DOCUMENT_TYPES.filter((t) => t !== 'HANDBOOK_ACK')].map((t) => (
            <button key={t || 'all'} type="button" onClick={() => setParams(t ? { type: t } : {}, { replace: true })} aria-pressed={type === t}
              className={`rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${type === t ? 'bg-ink text-white ring-ink' : 'text-ink-muted ring-line hover:text-ink'}`}>
              {t ? TYPE_LABELS[t] : 'All'}
            </button>
          ))}
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="No documents" />}>
          {(rows) => (
            <DataTable caption="HR documents" rows={rows} rowKey={(d) => d.id} columns={[
              { key: 't', header: 'Document', cell: (d) => <span><Link to={`/employees/documents/${d.id}`} className="font-medium text-accent-strong hover:underline">{d.title}</Link>{d.description && <span className="block max-w-md truncate text-xs text-ink-muted">{d.description}</span>}</span> },
              { key: 'y', header: 'Type', cell: (d) => <span className="text-ink-muted">{d.documentType ? TYPE_LABELS[d.documentType] ?? humanize(d.documentType) : '—'}</span> },
              { key: 'e', header: 'Employee', cell: (d) => (d.employee ? <EmployeeLink {...d.employee} /> : <span className="text-ink-subtle">Company-wide</span>) },
              { key: 'i', header: 'Dated', cell: (d) => (d.issuedAt ? formatDay(d.issuedAt) : '—') },
              { key: 'x', header: 'Expires', cell: (d) => (d.expiresAt ? formatDay(d.expiresAt) : '—') },
            ]} />
          )}
        </QueryState>
      </Card>
      {filing && <FileDocumentDialog onClose={() => setFiling(false)} />}
    </>
  );
}

function FileDocumentDialog({ onClose }: { onClose: () => void }) {
  const employees = useEmployees({});
  const [v, setV] = useState({ employeeId: '', documentType: 'PERFORMANCE_REVIEW', title: '', body: '' });
  const run = useHrMutation(() => hrService.createDocument(v));
  return (
    <Dialog open onClose={onClose} size="lg" title="File an HR document" description="Performance reviews also update the employee's review dates."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!v.employeeId || v.title.length < 3 || v.body.length < 10} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>File document</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Employee" htmlFor="dc-emp"><SelectInput id="dc-emp" value={v.employeeId} onChange={(e) => setV({ ...v, employeeId: e.target.value })}><option value="">Choose…</option>{employees.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</SelectInput></Field>
        <Field label="Type" htmlFor="dc-type"><SelectInput id="dc-type" value={v.documentType} onChange={(e) => setV({ ...v, documentType: e.target.value })}>{HR_DOCUMENT_TYPES.filter((t) => !['HANDBOOK', 'HANDBOOK_ACK', 'JOB_DESCRIPTION'].includes(t)).map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput></Field>
        <Field label="Title" className="sm:col-span-2" htmlFor="dc-title"><TextInput id="dc-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="Text (Markdown)" className="sm:col-span-2" htmlFor="dc-body"><TextArea id="dc-body" rows={10} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder={'# Performance Review\n\n## Strengths\n…'} /></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function HrDocumentPage() {
  const { id = '' } = useParams();
  const q = useHrDocument(id);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Link to="/employees/documents" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Documents</Link>
        <span className="ml-auto"><Button icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button></span>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
        <Card>{d.body ? <MarkdownView text={d.body} /> : <EmptyState icon={FileText} compact title={d.title} message="This record has no text body (file on record only)." />}</Card>
        <Card title="Details" className="print:hidden">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-ink-muted">Type</dt><dd>{d.documentType ? TYPE_LABELS[d.documentType] ?? humanize(d.documentType) : humanize(d.category)}</dd></div>
            {d.employee && <div><dt className="text-xs text-ink-muted">Employee</dt><dd><EmployeeLink {...d.employee} /></dd></div>}
            <div><dt className="text-xs text-ink-muted">Dated</dt><dd>{d.issuedAt ? formatDay(d.issuedAt) : '—'}</dd></div>
            {d.expiresAt && <div><dt className="text-xs text-ink-muted">Expires</dt><dd>{formatDay(d.expiresAt)}</dd></div>}
            <div><dt className="text-xs text-ink-muted">File</dt><dd className="break-all text-ink-muted">{d.fileName}</dd></div>
            {d.uploadedBy && <div><dt className="text-xs text-ink-muted">Filed by</dt><dd>{d.uploadedBy}</dd></div>}
          </dl>
        </Card>
      </div>
    </>
  );
}
