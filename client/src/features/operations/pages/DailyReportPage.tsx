import { ChevronLeft, ChevronRight, ClipboardList, Printer, Thermometer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, TextArea, TextInput } from '@/components/ui/Fields';
import { KpiCard } from '@/components/ui/KpiCard';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDailyReport, useOperationsMutation } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { formatDay, formatMoney } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { DoneBy, IncidentLink, minuteLabel, PersonSelect, RunStatusBadge, SeverityTag } from '../components/common';
import type { DailyReport, IncidentSeverity, RunStatus } from '../types';

export function DailyReportPage() {
  const today = useBusinessDate();
  const { date: param } = useParams();
  const date = param ?? today;
  const navigate = useNavigate();
  const q = useDailyReport(date);
  const go = (d: string) => navigate(d === today ? '/operations/daily-report' : `/operations/daily-report/${d}`);
  return (
    <>
      <PageHeader title="Daily management report" subtitle="Sales, labor, checklists, temperature exceptions, incidents and maintenance for one business day, with the manager’s notes"
        actions={
          <span className="flex flex-wrap items-center gap-2 print:hidden">
            <Button variant="ghost" aria-label="Previous day" icon={<ChevronLeft className="size-4" />} onClick={() => q.data && go(q.data.previous)} />
            <TextInput aria-label="Report date" type="date" className="h-8 w-40" max={today} value={date} onChange={(e) => e.target.value && go(e.target.value)} />
            <Button variant="ghost" aria-label="Next day" disabled={!q.data?.next} icon={<ChevronRight className="size-4" />} onClick={() => q.data?.next && go(q.data.next)} />
            <Button icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
          </span>
        } />
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!q.data ? <Skeleton className="h-96 w-full" /> : <Report r={q.data} />}
    </>
  );
}

function Report({ r }: { r: DailyReport }) {
  const s = r.sales;
  return (
    <>
      <h2 className="mb-3 text-lg font-semibold text-ink">{formatDay(r.date, 'long')}{r.isToday && <Badge tone="info" className="ml-2">Today · in progress</Badge>}</h2>
      {!s ? <Card><EmptyState icon={ClipboardList} compact title="No sales recorded" message="The cafe was closed, or the day’s sales have not been imported yet." /></Card> : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard size="sm" label="Net sales" value={formatMoney(s.netCents)} footnote={`${s.transactions} tickets · ${formatMoney(s.averageTicketCents)} average`} />
          <KpiCard size="sm" label="Mix" value={formatMoney(s.beverageCents)} footnote={`beverage · ${formatMoney(s.foodCents)} food · ${formatMoney(s.retailCents)} retail`} />
          <KpiCard size="sm" label="Hourly labor" value={formatMoney(r.labor.hourlyCostCents)} footnote={`${r.labor.workedHours} h worked${r.labor.laborPercent !== null ? ` · ${r.labor.laborPercent}% of sales` : ''}`} />
          <KpiCard size="sm" label="Tenders" value={formatMoney(s.cardCents)} footnote={`card · ${formatMoney(s.cashCents)} cash · ${formatMoney(s.discountCents)} discounts`} />
        </div>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Checklists" flush>
          <ul className="divide-y divide-line">
            {r.checklists.map((c) => (
              <li key={c.id} className="px-4 py-2 text-sm">
                <span className="flex items-center justify-between gap-2"><Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/operations/checklists/${c.id}`}>{c.name}</Link><RunStatusBadge status={c.status as RunStatus} /></span>
                <span className="text-xs"><DoneBy person={c.completedBy} at={c.completedAt} /></span>
              </li>
            ))}
            {r.checklists.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">No checklists this day.</li>}
          </ul>
        </Card>
        <Card title="On shift" flush>
          <ul className="divide-y divide-line">
            {r.labor.staff.map((p, i) => (
              <li key={i} className="flex justify-between px-4 py-1.5 text-sm"><span className="text-ink">{p.employee?.name}</span><span className="text-xs text-ink-muted">{minuteLabel(p.start)}–{minuteLabel(p.end)}{p.station ? ` · ${p.station}` : ''}</span></li>
            ))}
            {r.labor.staff.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">No shifts scheduled.</li>}
          </ul>
        </Card>
        <Card title="Exceptions">
          <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Temperature log</h3>
          {r.temperatureExceptions.length === 0 ? <p className="mt-1 text-sm text-ink-muted">All readings in range.</p> : (
            <ul className="mt-1 space-y-1 text-sm">{r.temperatureExceptions.map((t, i) => <li key={i}><Thermometer className="mr-1 inline size-3.5 text-critical" aria-hidden /><span className="font-medium text-critical">{t.value}{t.unit}</span> {t.label}{t.note && <span className="block text-xs text-ink-muted">{t.note}</span>}</li>)}</ul>
          )}
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-ink-subtle">Incidents</h3>
          {r.incidents.length === 0 ? <p className="mt-1 text-sm text-ink-muted">None reported.</p> : (
            <ul className="mt-1 space-y-1">{r.incidents.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-1.5 text-sm"><IncidentLink id={i.id} number={i.number} title={i.title} /><SeverityTag severity={i.severity as IncidentSeverity} /></li>)}</ul>
          )}
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-ink-subtle">Maintenance</h3>
          {r.maintenanceOpened.length + r.maintenanceResolved.length === 0 ? <p className="mt-1 text-sm text-ink-muted">No requests opened or resolved.</p> : (
            <ul className="mt-1 space-y-1 text-sm">
              {r.maintenanceOpened.map((m) => <li key={m.id}>Opened <Link className="text-accent-strong hover:underline" to={`/operations/maintenance/${m.id}`}>{m.requestNumber} {m.title}</Link></li>)}
              {r.maintenanceResolved.map((m) => <li key={m.id}>Resolved <Link className="text-accent-strong hover:underline" to={`/operations/maintenance/${m.id}`}>{m.requestNumber} {m.title}</Link>{m.costCents ? <> · <Money cents={m.costCents} /></> : null}</li>)}
            </ul>
          )}
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-ink-subtle">Tasks</h3>
          <p className="mt-1 text-sm text-ink-muted">{r.tasksCompleted.length} completed{r.tasksCompleted.length ? `: ${r.tasksCompleted.map((t) => `${t.number} (${t.completedBy?.name ?? '—'})`).join(', ')}` : ''} · {r.tasksOutstanding} outstanding and due</p>
        </Card>
      </div>
      <Notes r={r} />
    </>
  );
}

function Notes({ r }: { r: DailyReport }) {
  const [managerId, setManagerId] = useState(r.notes?.manager?.id ?? '');
  const [notes, setNotes] = useState(r.notes?.notes ?? '');
  const [issues, setIssues] = useState(r.notes?.issues ?? '');
  useEffect(() => { setNotes(r.notes?.notes ?? ''); setIssues(r.notes?.issues ?? ''); setManagerId(r.notes?.manager?.id ?? ''); }, [r.date]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useOperationsMutation((submit: boolean) => operationsService.saveDailyNotes(r.date, { managerId, notes: notes || null, issues: issues || null, submit }));
  return (
    <Card className="mt-5" title="Manager’s notes" action={r.notes?.submittedAt ? <StatusBadge status="COMPLETED" /> : undefined}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="How the day went" htmlFor="dr-notes"><TextArea id="dr-notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="Issues and follow-ups" htmlFor="dr-issues"><TextArea id="dr-issues" rows={4} value={issues} onChange={(e) => setIssues(e.target.value)} /></Field>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3 print:hidden">
        <div className="w-64"><PersonSelect id="dr-mgr" label="Manager" value={managerId} onChange={setManagerId} managersOnly /></div>
        <Button loading={save.isPending && save.variables === false} disabled={!managerId} onClick={() => save.mutate(false)}>Save</Button>
        <Button variant="primary" loading={save.isPending && save.variables === true} disabled={!managerId} onClick={() => save.mutate(true)}>Submit report</Button>
        {r.notes?.submittedAt && <span className="text-xs text-ink-muted">Submitted by {r.notes.manager?.name}</span>}
      </div>
      <MutationError error={save.error} />
    </Card>
  );
}
