import { HR_PAYROLL_DISCLAIMER } from '@ember/shared';
import { ArrowLeft, BadgeDollarSign, ClipboardList, FileText, Pencil, TrendingUp, UserMinus, UserRoundCog } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EmployeeOpsCard } from '@/features/operations/components/EmployeeOpsCard';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDepartments } from '@/hooks/useCompany';
import { useEmployee, useEmployees, useHrMutation } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { formatDay, humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { employmentLabel, formatMinutes, Initials } from '../components/common';
import type { EmployeeProfile } from '../types';

type Tab = 'overview' | 'history' | 'documents' | 'time' | 'payroll';
type Action = 'edit' | 'promote' | 'pay' | 'status' | 'terminate' | null;

export function EmployeeProfilePage() {
  const { id = '' } = useParams();
  const q = useEmployee(id);
  const [tab, setTab] = useState<Tab>('overview');
  const [action, setAction] = useState<Action>(null);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  const e = q.data;
  const employed = e.status !== 'TERMINATED';
  const payroll = e.payType !== 'OWNER_DRAW';

  return (
    <>
      <Link to="/employees/directory" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Directory</Link>
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <Initials name={e.name} className="size-14 text-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-ink">{e.name}</h1>
              <StatusBadge status={e.status} />
            </div>
            <p className="text-sm text-ink-muted">{e.jobTitle} · {e.department?.name ?? 'No department'} · <span className="tabular">{e.employeeNumber}</span></p>
            <p className="mt-0.5 text-xs text-ink-subtle">{employmentLabel(e.employmentType)} · {e.flsaStatus === 'EXEMPT' ? 'Exempt' : 'Non-exempt'} · hired {formatDay(e.hireDate)}{e.manager ? ` · reports to ${e.manager.name}` : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {e.status === 'ONBOARDING' && <ButtonLink to={`/employees/${e.id}/onboarding`} variant="primary" icon={<ClipboardList className="size-4" />}>Continue onboarding</ButtonLink>}
            <Button icon={<Pencil className="size-4" />} onClick={() => setAction('edit')}>Edit</Button>
            {employed && payroll && e.status !== 'ONBOARDING' && (
              <>
                <Button icon={<TrendingUp className="size-4" />} onClick={() => setAction('promote')}>Promote</Button>
                <Button icon={<BadgeDollarSign className="size-4" />} onClick={() => setAction('pay')}>Change pay</Button>
                <Button icon={<UserRoundCog className="size-4" />} onClick={() => setAction('status')}>{e.status === 'ON_LEAVE' ? 'Return to active' : 'Place on leave'}</Button>
                <Button variant="danger" icon={<UserMinus className="size-4" />} onClick={() => setAction('terminate')}>Terminate</Button>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="my-4">
        <Segmented label="Profile section" value={tab} onChange={setTab} options={[
          { value: 'overview', label: 'Overview' }, { value: 'history', label: 'History' }, { value: 'documents', label: `Documents (${e.documents.length})` },
          { value: 'time', label: 'Time off' }, ...(payroll ? [{ value: 'payroll' as Tab, label: 'Payroll' }] : []),
        ]} />
      </div>

      {tab === 'overview' && <OverviewTab e={e} />}
      {tab === 'history' && <HistoryTab e={e} />}
      {tab === 'documents' && <DocumentsTab e={e} />}
      {tab === 'time' && <TimeOffTab e={e} />}
      {tab === 'payroll' && <PayrollTab e={e} />}

      {action === 'edit' && <EditDialog e={e} onClose={() => setAction(null)} />}
      {action === 'promote' && <PromoteDialog e={e} onClose={() => setAction(null)} />}
      {action === 'pay' && <PayDialog e={e} onClose={() => setAction(null)} />}
      {action === 'status' && <StatusDialog e={e} onClose={() => setAction(null)} />}
      {action === 'terminate' && <TerminateDialog e={e} onClose={() => setAction(null)} />}
    </>
  );
}

function Detail({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || <span className="text-ink-subtle">—</span>}</dd>
    </div>
  );
}

function OverviewTab({ e }: { e: EmployeeProfile }) {
  const today = useBusinessDate();
  const offboarding = e.checklist.filter((t) => t.kind === 'OFFBOARDING');
  const toggle = useHrMutation(({ taskId, done }: { taskId: string; done: boolean }) => hrService.toggleTask(e.id, taskId, done));
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="Details">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Detail label="Compensation">{e.payDescription}</Detail>
          <Detail label={<span className="inline-flex items-center gap-1">Classification <LearnTip topic="classifications" /></span>}>{employmentLabel(e.employmentType)}, {e.flsaStatus === 'EXEMPT' ? 'exempt' : 'non-exempt'}</Detail>
          <Detail label="Withholding estimate">{e.payType === 'OWNER_DRAW' ? 'n/a' : `${(e.withholdingBps / 100).toFixed(1)}% federal`}</Detail>
          <Detail label="Email">{e.contact.email}</Detail>
          <Detail label="Phone">{e.contact.phone}</Detail>
          <Detail label="Address">{e.contact.addressLine1 ? `${e.contact.addressLine1}, ${e.contact.city ?? ''} ${e.contact.state ?? ''} ${e.contact.postalCode ?? ''}` : null}</Detail>
          <Detail label="Emergency contact">{e.emergencyContact.name ? `${e.emergencyContact.name} (${e.emergencyContact.relation})` : null}</Detail>
          <Detail label="Emergency phone">{e.emergencyContact.phone}</Detail>
          <Detail label="Manager">{e.manager ? <Link to={`/employees/${e.manager.id}`} className="text-accent-strong hover:underline">{e.manager.name}</Link> : null}</Detail>
          <Detail label="Last review">{e.lastReviewOn && formatDay(e.lastReviewOn)}</Detail>
          <Detail label="Next review">{e.nextReviewOn && <span className={e.nextReviewOn < today ? 'font-medium text-critical' : ''}>{formatDay(e.nextReviewOn)}</span>}</Detail>
          <Detail label="Handbook acknowledged">{e.handbookAcknowledgedOn && formatDay(e.handbookAcknowledgedOn)}</Detail>
          {e.terminationDate && <Detail label="Terminated">{formatDay(e.terminationDate)} · {e.terminationReason}</Detail>}
          {e.terminationDate && <Detail label="Eligible for rehire">{e.rehireEligible ? 'Yes' : 'No'}</Detail>}
          {e.user && <Detail label="App login">{e.user.email} ({humanize(e.user.status)})</Detail>}
        </dl>
      </Card>
      <div className="space-y-5">
        {e.directReports.length > 0 && (
          <Card title="Direct reports">
            <ul className="space-y-1.5 text-sm">{e.directReports.map((r) => <li key={r.id} className="flex justify-between gap-2"><Link to={`/employees/${r.id}`} className="text-accent-strong hover:underline">{r.name}</Link><span className="text-xs text-ink-muted">{r.jobTitle}</span></li>)}</ul>
          </Card>
        )}
        {offboarding.length > 0 && (
          <Card title="Offboarding checklist" flush>
            <ul className="divide-y divide-line">
              {offboarding.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-4 py-2">
                  <input type="checkbox" className="mt-1 accent-accent" checked={Boolean(t.completedOn)} aria-label={t.title} onChange={(ev) => toggle.mutate({ taskId: t.id, done: ev.target.checked })} />
                  <span className="text-sm text-ink">{t.title}{t.description && <span className="block text-xs text-ink-muted">{t.description}</span>}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <EmployeeOpsCard employeeId={e.id} />
        <Card title={<span className="inline-flex items-center gap-1">Year to date <LearnTip topic="grossVsNet" /></span>}>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Gross pay</dt><dd><Money cents={e.ytd.grossCents} /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Employee withholding</dt><dd><Money cents={-e.ytd.employeeTaxesCents} /></dd></div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Net pay</dt><dd><Money cents={e.ytd.netCents} /></dd></div>
            <div className="flex justify-between pt-2 text-ink-muted"><dt>Employer taxes (not deducted)</dt><dd><Money cents={e.ytd.employerTaxesCents} /></dd></div>
          </dl>
        </Card>
      </div>
    </div>
  );
}

const EVENT_LABELS: Record<string, string> = {
  HIRE: 'Hired', PROMOTION: 'Promotion', COMPENSATION_CHANGE: 'Pay change', STATUS_CHANGE: 'Status', DEPARTMENT_CHANGE: 'Department', TERMINATION: 'Termination', REVIEW: 'Review',
};

function HistoryTab({ e }: { e: EmployeeProfile }) {
  if (!e.history.length) return <Card><EmptyState icon={ClipboardList} compact title="No history yet" message="Events appear once the employee is activated." /></Card>;
  return (
    <Card title="Employment history">
      <ol className="relative space-y-4 border-l border-line pl-5">
        {e.history.map((h) => (
          <li key={h.id}>
            <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-accent" aria-hidden />
            <p className="text-xs text-ink-muted">{formatDay(h.date)} · {EVENT_LABELS[h.type] ?? humanize(h.type)}</p>
            <p className="text-sm font-medium text-ink">{h.summary}</p>
            {h.reason && <p className="text-xs text-ink-muted">{h.reason}</p>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function DocumentsTab({ e }: { e: EmployeeProfile }) {
  return (
    <Card flush title="Employee file">
      <DataTable caption="Employee documents" rows={e.documents} rowKey={(d) => d.id} empty={<EmptyState icon={FileText} compact title="No documents" />} columns={[
        { key: 't', header: 'Document', cell: (d) => <Link to={`/employees/documents/${d.id}`} className="font-medium text-accent-strong hover:underline">{d.title}</Link> },
        { key: 'y', header: 'Type', cell: (d) => <span className="text-ink-muted">{humanize(d.documentType ?? d.category)}</span> },
        { key: 'i', header: 'Dated', cell: (d) => (d.issuedAt ? formatDay(d.issuedAt) : '—') },
        { key: 'x', header: 'Expires', cell: (d) => (d.expiresAt ? formatDay(d.expiresAt) : '—') },
      ]} />
    </Card>
  );
}

function TimeOffTab({ e }: { e: EmployeeProfile }) {
  return (
    <Card flush title="Time-off requests" action={<Link to="/employees/time-off" className="text-xs font-medium text-accent-strong hover:underline">All requests</Link>}>
      <DataTable caption="Time off" rows={e.leave} rowKey={(l) => l.id} empty={<p className="px-4 py-3 text-sm text-ink-muted">No requests.</p>} columns={[
        { key: 't', header: 'Type', cell: (l) => humanize(l.type) },
        { key: 'd', header: 'Dates', cell: (l) => `${formatDay(l.startDate, 'short')}${l.endDate !== l.startDate ? ` – ${formatDay(l.endDate, 'short')}` : ''}` },
        { key: 'h', header: 'Hours', numeric: true, cell: (l) => l.hours },
        { key: 's', header: 'Status', cell: (l) => <StatusBadge status={l.status} /> },
      ]} />
    </Card>
  );
}

function PayrollTab({ e }: { e: EmployeeProfile }) {
  return (
    <>
      <Card flush title="Pay history">
        <DataTable caption="Pay history" rows={e.payroll} rowKey={(p) => p.runId} empty={<p className="px-4 py-3 text-sm text-ink-muted">No payroll yet.</p>} columns={[
          { key: 'p', header: 'Period', cell: (p) => <Link to={`/employees/payroll/${p.runId}`} className="text-accent-strong hover:underline">{formatDay(p.periodStart, 'short')} – {formatDay(p.periodEnd, 'short')}</Link> },
          { key: 'd', header: 'Paid', cell: (p) => formatDay(p.payDate) },
          { key: 'h', header: 'Hours', numeric: true, cell: (p) => (e.payType === 'HOURLY' ? <span>{formatMinutes(p.minutes)}{p.overtimeMinutes ? <span className="ml-1 text-serious">(OT {formatMinutes(p.overtimeMinutes)})</span> : null}</span> : 'Salary') },
          { key: 'g', header: 'Gross', numeric: true, cell: (p) => <Money cents={p.grossCents} /> },
          { key: 'n', header: 'Net', numeric: true, cell: (p) => <Money cents={p.netCents} strong /> },
          { key: 's', header: '', cell: (p) => <StatusBadge status={p.status} /> },
        ]} />
      </Card>
      <p className="mt-2 text-xs text-ink-subtle">{HR_PAYROLL_DISCLAIMER}</p>
    </>
  );
}

// ── Action dialogs ─────────────────────────────────────────────────────────

function ActionDialog({ title, description, onClose, onSubmit, pending, error, children, danger, submitLabel, disabled }: {
  title: string; description?: ReactNode; onClose: () => void; onSubmit: () => void; pending: boolean; error: unknown; children: ReactNode; danger?: boolean; submitLabel: string; disabled?: boolean;
}) {
  return (
    <Dialog open onClose={onClose} title={title} description={description} footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={pending} disabled={disabled} onClick={onSubmit}>{submitLabel}</Button></>}>
      <div className="space-y-3">{children}</div>
      <div className="mt-3"><MutationError error={error} /></div>
    </Dialog>
  );
}

function EditDialog({ e, onClose }: { e: EmployeeProfile; onClose: () => void }) {
  const departments = useDepartments({ status: 'ACTIVE' });
  const managers = useEmployees({ status: 'ACTIVE' });
  const [v, setV] = useState({
    phone: e.contact.phone ?? '', email: e.contact.email ?? '', addressLine1: e.contact.addressLine1 ?? '', postalCode: e.contact.postalCode ?? '',
    emergencyContactName: e.emergencyContact.name ?? '', emergencyContactRelation: e.emergencyContact.relation ?? '', emergencyContactPhone: e.emergencyContact.phone ?? '',
    managerId: e.manager?.id ?? '', departmentId: e.department?.id ?? '',
  });
  const save = useHrMutation(() => hrService.updateEmployee(e.id, { ...v, managerId: v.managerId || null, departmentId: v.departmentId || null }));
  const f = (key: keyof typeof v) => ({ value: v[key], onChange: (ev: { target: { value: string } }) => setV({ ...v, [key]: ev.target.value }) });
  return (
    <ActionDialog title={`Edit ${e.name}`} onClose={onClose} pending={save.isPending} error={save.error} submitLabel="Save" onSubmit={async () => { await save.mutateAsync(undefined); onClose(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email" htmlFor="ed-email"><TextInput id="ed-email" {...f('email')} /></Field>
        <Field label="Phone" htmlFor="ed-phone"><TextInput id="ed-phone" {...f('phone')} /></Field>
        <Field label="Street address" htmlFor="ed-addr"><TextInput id="ed-addr" {...f('addressLine1')} /></Field>
        <Field label="ZIP" htmlFor="ed-zip"><TextInput id="ed-zip" {...f('postalCode')} /></Field>
        <Field label="Emergency contact" htmlFor="ed-ec"><TextInput id="ed-ec" {...f('emergencyContactName')} /></Field>
        <Field label="Relation" htmlFor="ed-er"><TextInput id="ed-er" {...f('emergencyContactRelation')} /></Field>
        <Field label="Emergency phone" htmlFor="ed-ep"><TextInput id="ed-ep" {...f('emergencyContactPhone')} /></Field>
        <Field label="Department" htmlFor="ed-dept"><SelectInput id="ed-dept" {...f('departmentId')}><option value="">None</option>{departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectInput></Field>
        <Field label="Manager" className="sm:col-span-2" htmlFor="ed-mgr"><SelectInput id="ed-mgr" {...f('managerId')}><option value="">None</option>{managers.data?.filter((m) => m.id !== e.id).map((m) => <option key={m.id} value={m.id}>{m.name} · {m.jobTitle}</option>)}</SelectInput></Field>
      </div>
    </ActionDialog>
  );
}

function PromoteDialog({ e, onClose }: { e: EmployeeProfile; onClose: () => void }) {
  const [title, setTitle] = useState(e.jobTitle);
  const [rate, setRate] = useState(e.payRateCents);
  const [date, setDate] = useState(useBusinessDate());
  const [reason, setReason] = useState('');
  const run = useHrMutation(() => hrService.promote(e.id, { jobTitle: title, payRateCents: rate !== e.payRateCents ? rate : null, effectiveDate: date, reason }));
  return (
    <ActionDialog title={`Promote ${e.name}`} description={`Currently ${e.jobTitle} at ${e.payDescription}`} onClose={onClose} pending={run.isPending} error={run.error} submitLabel="Record promotion"
      disabled={title.trim() === e.jobTitle} onSubmit={async () => { await run.mutateAsync(undefined); onClose(); }}>
      <Field label="New title" htmlFor="pr-title"><TextInput id="pr-title" value={title} onChange={(ev) => setTitle(ev.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={e.payType === 'HOURLY' ? 'New hourly rate' : 'New salary'} htmlFor="pr-rate"><MoneyInput id="pr-rate" value={rate} onChange={setRate} /></Field>
        <Field label="Effective date" htmlFor="pr-date"><TextInput id="pr-date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
      </div>
      <Field label="Reason" htmlFor="pr-reason"><TextInput id="pr-reason" value={reason} onChange={(ev) => setReason(ev.target.value)} /></Field>
    </ActionDialog>
  );
}

function PayDialog({ e, onClose }: { e: EmployeeProfile; onClose: () => void }) {
  const [payType, setPayType] = useState<'HOURLY' | 'SALARY'>(e.payType === 'SALARY' ? 'SALARY' : 'HOURLY');
  const [rate, setRate] = useState(e.payRateCents);
  const [date, setDate] = useState(useBusinessDate());
  const [reason, setReason] = useState('');
  const run = useHrMutation(() => hrService.compensation(e.id, { payType, payRateCents: rate, effectiveDate: date, reason }));
  return (
    <ActionDialog title={`Change pay · ${e.name}`} description={`Current: ${e.payDescription}. Applies to the next payroll run.`} onClose={onClose} pending={run.isPending} error={run.error}
      submitLabel="Save change" disabled={reason.trim().length < 3} onSubmit={async () => { await run.mutateAsync(undefined); onClose(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pay type" htmlFor="py-type"><SelectInput id="py-type" value={payType} onChange={(ev) => setPayType(ev.target.value as 'HOURLY' | 'SALARY')}><option value="HOURLY">Hourly</option><option value="SALARY">Salary</option></SelectInput></Field>
        <Field label={payType === 'HOURLY' ? 'Hourly rate' : 'Annual salary'} htmlFor="py-rate"><MoneyInput id="py-rate" value={rate} onChange={setRate} /></Field>
        <Field label="Effective date" htmlFor="py-date"><TextInput id="py-date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
        <Field label="Reason" htmlFor="py-reason"><TextInput id="py-reason" placeholder="e.g. Annual review" value={reason} onChange={(ev) => setReason(ev.target.value)} /></Field>
      </div>
    </ActionDialog>
  );
}

function StatusDialog({ e, onClose }: { e: EmployeeProfile; onClose: () => void }) {
  const next = e.status === 'ON_LEAVE' ? 'ACTIVE' : 'ON_LEAVE';
  const [date, setDate] = useState(useBusinessDate());
  const [reason, setReason] = useState('');
  const run = useHrMutation(() => hrService.status(e.id, { status: next, effectiveDate: date, reason }));
  return (
    <ActionDialog title={next === 'ON_LEAVE' ? `Place ${e.name} on leave` : `Return ${e.name} to active`} onClose={onClose} pending={run.isPending} error={run.error}
      submitLabel="Confirm" onSubmit={async () => { await run.mutateAsync(undefined); onClose(); }}>
      <Field label="Effective date" htmlFor="st-date"><TextInput id="st-date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
      <Field label="Reason" htmlFor="st-reason"><TextInput id="st-reason" value={reason} onChange={(ev) => setReason(ev.target.value)} /></Field>
    </ActionDialog>
  );
}

function TerminateDialog({ e, onClose }: { e: EmployeeProfile; onClose: () => void }) {
  const [date, setDate] = useState(useBusinessDate());
  const [type, setType] = useState<'VOLUNTARY' | 'INVOLUNTARY'>('VOLUNTARY');
  const [reason, setReason] = useState('');
  const [rehire, setRehire] = useState(true);
  const run = useHrMutation(() => hrService.terminate(e.id, { date, type, reason, rehireEligible: rehire }));
  return (
    <ActionDialog danger title={`End employment · ${e.name}`} description="Removes future shifts, cancels pending time off, disables any app login and starts the offboarding checklist." onClose={onClose}
      pending={run.isPending} error={run.error} submitLabel="Terminate" disabled={reason.trim().length < 3} onSubmit={async () => { await run.mutateAsync(undefined); onClose(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Last day" htmlFor="tm-date"><TextInput id="tm-date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
        <Field label="Type" htmlFor="tm-type"><SelectInput id="tm-type" value={type} onChange={(ev) => setType(ev.target.value as 'VOLUNTARY' | 'INVOLUNTARY')}><option value="VOLUNTARY">Resignation (voluntary)</option><option value="INVOLUNTARY">Dismissal (involuntary)</option></SelectInput></Field>
      </div>
      <Field label="Reason" htmlFor="tm-reason"><TextInput id="tm-reason" value={reason} onChange={(ev) => setReason(ev.target.value)} /></Field>
      <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-accent" checked={rehire} onChange={(ev) => setRehire(ev.target.checked)} /> Eligible for rehire</label>
      <p className="text-xs text-ink-muted">Texas final pay: within 6 calendar days if discharged; by the next regular payday if the employee resigns. <LearnTip topic="retention" /></p>
    </ActionDialog>
  );
}
