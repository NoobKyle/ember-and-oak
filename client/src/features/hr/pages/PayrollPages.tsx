import { HR_PAYROLL_DISCLAIMER } from '@ember/shared';
import { ArrowLeft, Banknote, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useEmployees, useHrMutation, usePayrollRun, usePayrollRuns } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { formatDay } from '@/utils/format';
import { EntryLink, MutationError, SummaryStat } from '@/features/finance/components/common';
import { formatMinutes, OvertimeBadge } from '../components/common';
import type { PayrollRunDetail } from '../types';

export function PayrollRunsPage() {
  const q = usePayrollRuns();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Payroll" subtitle="Biweekly runs: draft from approved timesheets, approve to post to the ledger, then pay"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New payroll run</Button>} />
      <div className="mb-4"><LearnPanel topic="employerCosts">{HR_PAYROLL_DISCLAIMER}</LearnPanel></div>
      <Card flush>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.runs.length === 0} empty={<EmptyState icon={Banknote} compact title="No payroll yet" />}>
          {(d) => (
            <DataTable caption="Payroll runs" rows={d.runs} rowKey={(r) => r.id} columns={[
              { key: 'p', header: 'Pay period', cell: (r) => <Link to={`/employees/payroll/${r.id}`} className="font-medium text-accent-strong hover:underline">{formatDay(r.periodStart, 'short')} – {formatDay(r.periodEnd)}</Link> },
              { key: 'd', header: 'Pay date', cell: (r) => formatDay(r.payDate) },
              { key: 'e', header: 'Employees', numeric: true, cell: (r) => r.employees },
              { key: 'g', header: 'Gross', numeric: true, cell: (r) => <Money cents={r.grossCents} /> },
              { key: 'w', header: 'Withheld', numeric: true, cell: (r) => <Money cents={r.employeeTaxesCents} /> },
              { key: 'n', header: 'Net pay', numeric: true, cell: (r) => <Money cents={r.netCents} /> },
              { key: 't', header: 'Employer taxes', numeric: true, cell: (r) => <Money cents={r.employerTaxesCents} /> },
              { key: 'c', header: 'Total cost', numeric: true, cell: (r) => <Money cents={r.employerCostCents} strong /> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && q.data && <NewRunDialog next={q.data.next} onClose={() => setCreating(false)} />}
    </>
  );
}

function NewRunDialog({ next, onClose }: { next: { periodStart: string; periodEnd: string; payDate: string }; onClose: () => void }) {
  const navigate = useNavigate();
  const [period, setPeriod] = useState(next);
  const employees = useEmployees({});
  const eligible = (employees.data ?? []).filter((e) => (e.status === 'ACTIVE' || e.status === 'ON_LEAVE') && e.payType !== 'OWNER_DRAW');
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => setSelected(eligible.map((e) => e.id)), [employees.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const create = useHrMutation(() => hrService.createRun({ ...period, employeeIds: selected }));
  return (
    <Dialog open onClose={onClose} size="lg" title="New payroll run" description="Hourly pay uses approved timesheets in the period; salaried pay is 1/26 of annual salary."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={create.isPending} disabled={selected.length === 0} onClick={async () => { const r = await create.mutateAsync(undefined); navigate(`/employees/payroll/${r.id}`); }}>Create draft</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Period start" htmlFor="pr-start"><TextInput id="pr-start" type="date" value={period.periodStart} onChange={(e) => setPeriod({ ...period, periodStart: e.target.value })} /></Field>
        <Field label="Period end" htmlFor="pr-end"><TextInput id="pr-end" type="date" value={period.periodEnd} onChange={(e) => setPeriod({ ...period, periodEnd: e.target.value })} /></Field>
        <Field label="Pay date" htmlFor="pr-pay"><TextInput id="pr-pay" type="date" value={period.payDate} onChange={(e) => setPeriod({ ...period, payDate: e.target.value })} /></Field>
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1 text-xs font-medium text-ink-muted">Employees ({selected.length} selected)</legend>
        <ul className="grid gap-1 sm:grid-cols-2">
          {eligible.map((e) => (
            <li key={e.id}>
              <label className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-surface-muted">
                <input type="checkbox" className="accent-accent" checked={selected.includes(e.id)} onChange={(ev) => setSelected(ev.target.checked ? [...selected, e.id] : selected.filter((x) => x !== e.id))} />
                <span>{e.name}</span><span className="text-xs text-ink-muted">{e.payType === 'HOURLY' ? 'Hourly' : 'Salary'}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-muted">Employees in onboarding or terminated before the period are not eligible.</p>
      </fieldset>
      <div className="mt-2"><MutationError error={create.error} /></div>
    </Dialog>
  );
}

export function PayrollRunPage() {
  const { id = '' } = useParams();
  const q = usePayrollRun(id);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  return <RunDetail run={q.data} />;
}

function RunDetail({ run }: { run: PayrollRunDetail }) {
  const navigate = useNavigate();
  const approve = useHrMutation(() => hrService.approveRun(run.id));
  const pay = useHrMutation(() => hrService.payRun(run.id));
  const del = useHrMutation(() => hrService.deleteRun(run.id));
  const draft = run.status === 'DRAFT';
  const t = run.totals;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/employees/payroll" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Payroll</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Payroll {formatDay(run.periodStart, 'short')} – {formatDay(run.periodEnd)}</h1>
        <StatusBadge status={run.status} />
        <span className="ml-auto flex flex-wrap gap-2">
          {draft && <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={async () => { await del.mutateAsync(undefined); navigate('/employees/payroll'); }}>Delete draft</Button>}
          {draft && <Button variant="primary" icon={<CheckCircle2 className="size-4" />} loading={approve.isPending} onClick={() => approve.mutate(undefined)}>Approve &amp; post</Button>}
          {run.status === 'APPROVED' && <Button variant="primary" icon={<Banknote className="size-4" />} loading={pay.isPending} onClick={() => pay.mutate(undefined)}>Pay {formatDay(run.payDate, 'short')}</Button>}
        </span>
      </div>
      <MutationError error={approve.error ?? pay.error ?? del.error} />

      <Card>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <SummaryStat label={<span className="inline-flex items-center gap-1">Gross wages <LearnTip topic="grossVsNet" /></span>}><Money cents={t.grossCents} /></SummaryStat>
          <SummaryStat label="Employee withholding"><Money cents={t.employeeTaxesCents} /></SummaryStat>
          <SummaryStat label="Net pay (to employees)"><Money cents={t.netCents} /></SummaryStat>
          <SummaryStat label="Employer taxes"><Money cents={t.employerTaxesCents} /></SummaryStat>
          <SummaryStat label="Total employer cost"><Money cents={t.employerCostCents} /></SummaryStat>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">
          Pay date {formatDay(run.payDate)}.
          {run.accrualEntry && <> Accrual <EntryLink {...run.accrualEntry} />.</>}
          {run.paymentEntry && <> Payment <EntryLink {...run.paymentEntry} />.</>}
          {run.lockedTimeEntries > 0 && <> {run.lockedTimeEntries} timesheet lines locked.</>}
          {draft && ' Approving posts wages to 6000, employer taxes to 6010 and the liabilities to 2200–2220.'}
        </p>
      </Card>

      <Card className="mt-5" flush title="Pay lines" description={draft ? 'Hours come from approved timesheets. Adjust if a punch was missed.' : undefined}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-muted text-xs text-ink-muted">
                <th className="px-3 py-2 text-left font-medium">Employee</th>
                <th className="px-3 py-2 text-right font-medium">Regular</th>
                <th className="px-3 py-2 text-right font-medium">Overtime <LearnTip topic="overtime" /></th>
                <th className="px-3 py-2 text-right font-medium">Rate</th>
                <th className="px-3 py-2 text-right font-medium">Gross</th>
                <th className="px-3 py-2 text-right font-medium">FICA</th>
                <th className="px-3 py-2 text-right font-medium">Fed. est.</th>
                <th className="px-3 py-2 text-right font-medium">Net</th>
                <th className="border-l border-line px-3 py-2 text-right font-medium">Employer FICA</th>
                <th className="px-3 py-2 text-right font-medium">FUTA + SUTA</th>
                <th className="px-3 py-2 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {run.items.map((i) => <PayLine key={i.id} runId={run.id} item={i} editable={draft} />)}
            </tbody>
            <tfoot>
              <tr className="border-t border-line-strong font-semibold">
                <td className="px-3 py-2" colSpan={4}>Total</td>
                <td className="px-3 py-2 text-right"><Money cents={t.grossCents} /></td>
                <td className="px-3 py-2 text-right" colSpan={2}><Money cents={t.employeeTaxesCents} /></td>
                <td className="px-3 py-2 text-right"><Money cents={t.netCents} /></td>
                <td className="border-l border-line px-3 py-2 text-right" colSpan={2}><Money cents={t.employerTaxesCents} /></td>
                <td className="px-3 py-2 text-right"><Money cents={t.employerCostCents} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <p className="mt-2 text-xs text-ink-subtle">{HR_PAYROLL_DISCLAIMER}</p>
    </>
  );
}

function PayLine({ runId, item: i, editable }: { runId: string; item: PayrollRunDetail['items'][number]; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [reg, setReg] = useState((i.regularMinutes / 60).toString());
  const [ot, setOt] = useState((i.overtimeMinutes / 60).toString());
  const save = useHrMutation(() => hrService.updateRunItem(runId, i.id, { regularMinutes: Math.round(Number(reg) * 60), overtimeMinutes: Math.round(Number(ot) * 60) }));
  const hourly = i.employee.payType === 'HOURLY';
  return (
    <tr className="border-b border-line">
      <td className="px-3 py-2"><Link to={`/employees/${i.employee.id}`} className="font-medium text-ink hover:underline">{i.employee.name}</Link><span className="block text-xs text-ink-muted">{hourly ? 'Hourly' : 'Salary'} · {i.employee.flsaStatus === 'EXEMPT' ? 'exempt' : 'non-exempt'}</span></td>
      {editing ? (
        <>
          <td className="px-3 py-2 text-right"><TextInput aria-label="Regular hours" className="w-20 text-right" value={reg} onChange={(e) => setReg(e.target.value)} /></td>
          <td className="px-3 py-2 text-right">
            <TextInput aria-label="Overtime hours" className="w-20 text-right" value={ot} onChange={(e) => setOt(e.target.value)} />
            <span className="mt-1 flex justify-end gap-1">
              <Button className="h-6 px-2 text-xs" onClick={() => setEditing(false)}>Cancel</Button>
              <Button className="h-6 px-2 text-xs" variant="primary" loading={save.isPending} onClick={async () => { await save.mutateAsync(undefined); setEditing(false); }}>Save</Button>
            </span>
          </td>
        </>
      ) : (
        <>
          <td className="px-3 py-2 text-right tabular">{hourly ? formatMinutes(i.regularMinutes) : '—'}</td>
          <td className="px-3 py-2 text-right tabular">
            {hourly ? <span className="inline-flex items-center gap-1">{i.overtimeMinutes ? <OvertimeBadge /> : null}{formatMinutes(i.overtimeMinutes)}</span> : '—'}
            {editable && hourly && <button type="button" className="ml-2 text-xs text-accent-strong hover:underline" onClick={() => setEditing(true)}>Edit</button>}
          </td>
        </>
      )}
      <td className="px-3 py-2 text-right"><Money cents={i.rateCents} />{hourly ? '/h' : '/period'}</td>
      <td className="px-3 py-2 text-right"><Money cents={i.grossCents} strong /></td>
      <td className="px-3 py-2 text-right"><Money cents={i.employeeFicaCents} /></td>
      <td className="px-3 py-2 text-right"><Money cents={i.federalWithholdingCents} /></td>
      <td className="px-3 py-2 text-right"><Money cents={i.netCents} strong /></td>
      <td className="border-l border-line px-3 py-2 text-right"><Money cents={i.employerFicaCents} /></td>
      <td className="px-3 py-2 text-right"><Money cents={i.futaCents + i.sutaCents} /></td>
      <td className="px-3 py-2 text-right"><Money cents={i.employerCostCents} /></td>
      {save.error ? <td><MutationError error={save.error} /></td> : null}
    </tr>
  );
}
