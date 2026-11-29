import { clockToMinutes } from '@ember/shared';
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useHrMutation, useTimesheets } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { formatDay } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { AttendanceBadge, EmployeeLink, formatMinutes, formatRange, OvertimeBadge, shiftWeek, weekOf } from '../components/common';
import type { WeekTimesheets } from '../types';

export function TimesheetsPage() {
  const today = useBusinessDate();
  const [params, setParams] = useSearchParams();
  const week = params.get('week') ?? weekOf(today);
  const q = useTimesheets(week);
  const [adding, setAdding] = useState(false);
  const decide = useHrMutation(({ ids, decision }: { ids: string[]; decision: 'APPROVED' | 'REJECTED' }) => hrService.decideTime(ids, decision));
  const pendingIds = q.data?.rows.flatMap((r) => r.lines.filter((l) => l.status === 'PENDING').map((l) => l.id)) ?? [];
  const go = (w: string) => setParams({ week: w }, { replace: true });

  return (
    <>
      <PageHeader title="Timesheets" subtitle={q.data ? `Week of ${formatDay(q.data.weekStart)} · only approved time is paid` : 'Clocked hours and attendance'}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <Button aria-label="Previous week" icon={<ChevronLeft className="size-4" />} onClick={() => go(shiftWeek(week, -1))} />
            <Button onClick={() => go(weekOf(today))}>This week</Button>
            <Button aria-label="Next week" icon={<ChevronRight className="size-4" />} onClick={() => go(shiftWeek(week, 1))} />
            <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add entry</Button>
            <Button variant="primary" icon={<Check className="size-4" />} disabled={!pendingIds.length} loading={decide.isPending} onClick={() => decide.mutate({ ids: pendingIds, decision: 'APPROVED' })}>
              Approve all ({pendingIds.length})
            </Button>
          </span>
        } />
      <MutationError error={decide.error} />
      {q.isError ? <ErrorMessage error={q.error} /> : !q.data ? <Skeleton className="h-96 w-full" /> : (
        <>
          <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-muted">
            <span>Worked <strong className="text-ink">{formatMinutes(q.data.summary.minutes)}</strong></span>
            <span className="inline-flex items-center gap-1">Overtime <strong className={q.data.summary.overtimeMinutes ? 'text-serious' : 'text-ink'}>{formatMinutes(q.data.summary.overtimeMinutes)}</strong> <LearnTip topic="overtime" /></span>
            <span>Late arrivals <strong className="text-ink">{q.data.summary.late}</strong></span>
            <span>Absences <strong className="text-ink">{q.data.summary.absent}</strong></span>
          </div>
          <div className="space-y-4">
            {q.data.rows.map((r) => <EmployeeWeek key={r.employee.id} row={r} onDecide={(ids, decision) => decide.mutate({ ids, decision })} />)}
          </div>
        </>
      )}
      {adding && q.data && <AddEntryDialog rows={q.data.rows} defaultDate={today} onClose={() => setAdding(false)} />}
    </>
  );
}

function EmployeeWeek({ row, onDecide }: { row: WeekTimesheets['rows'][number]; onDecide: (ids: string[], d: 'APPROVED' | 'REJECTED') => void }) {
  const items = [
    ...row.lines.map((l) => ({ kind: 'line' as const, date: l.date, line: l })),
    ...row.missed.map((m) => ({ kind: 'missed' as const, date: m.date, missed: m })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  if (items.length === 0) return null;
  return (
    <Card flush
      title={<span className="flex items-center gap-2"><EmployeeLink id={row.employee.id} name={row.employee.name} />{row.overtime && <OvertimeBadge />}</span>}
      action={<span className="text-xs text-ink-muted">{formatMinutes(row.totals.minutes)} worked · {formatMinutes(row.totals.scheduledMinutes)} scheduled{row.totals.overtimeMinutes ? ` · ${formatMinutes(row.totals.overtimeMinutes)} OT` : ''}</span>}>
      <table className="w-full text-sm">
        <tbody>
          {items.map((it) =>
            it.kind === 'line' ? (
              <tr key={it.line.id} className="border-b border-line last:border-0">
                <td className="w-32 px-4 py-2 text-ink-muted">{formatDay(it.date, 'short')} <span className="text-xs">{new Date(`${it.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span></td>
                <td className="px-4 py-2 tabular">{formatRange(it.line.clockIn, it.line.clockOut)}{it.line.breakMinutes ? <span className="text-xs text-ink-muted"> · {it.line.breakMinutes}m break</span> : null}</td>
                <td className="px-4 py-2 text-xs text-ink-muted">{it.line.shift ? `Scheduled ${formatRange(it.line.shift.startMinute, it.line.shift.endMinute)}` : 'No shift'}{it.line.notes ? ` · ${it.line.notes}` : ''}</td>
                <td className="px-4 py-2"><AttendanceBadge value={it.line.attendance} /></td>
                <td className="px-4 py-2 text-right tabular">{formatMinutes(it.line.minutes)}</td>
                <td className="px-4 py-2"><StatusBadge status={it.line.locked ? 'PAID' : it.line.status} /></td>
                <td className="w-24 px-4 py-2 text-right">
                  {it.line.status === 'PENDING' && (
                    <span className="inline-flex gap-1">
                      <Button className="h-7 px-2" aria-label="Approve" icon={<Check className="size-3.5" />} onClick={() => onDecide([it.line.id], 'APPROVED')} />
                      <Button className="h-7 px-2" aria-label="Reject" icon={<X className="size-3.5" />} onClick={() => onDecide([it.line.id], 'REJECTED')} />
                    </span>
                  )}
                </td>
              </tr>
            ) : (
              <tr key={it.missed.shiftId} className="border-b border-line bg-surface-muted/50 last:border-0">
                <td className="px-4 py-2 text-ink-muted">{formatDay(it.date, 'short')}</td>
                <td className="px-4 py-2 text-ink-subtle">No punch</td>
                <td className="px-4 py-2 text-xs text-ink-muted">Scheduled {formatRange(it.missed.startMinute, it.missed.endMinute)}</td>
                <td className="px-4 py-2"><AttendanceBadge value={it.missed.attendance} /></td>
                <td colSpan={3} />
              </tr>
            ),
          )}
        </tbody>
      </table>
    </Card>
  );
}

function AddEntryDialog({ rows, defaultDate, onClose }: { rows: WeekTimesheets['rows']; defaultDate: string; onClose: () => void }) {
  const [v, setV] = useState({ employeeId: rows[0]?.employee.id ?? '', date: defaultDate, clockIn: '07:00', clockOut: '13:00', breakMinutes: 0, notes: '' });
  const inMin = clockToMinutes(v.clockIn);
  const outMin = clockToMinutes(v.clockOut);
  const save = useHrMutation(() => hrService.createTimeEntry({ ...v, clockIn: inMin, clockOut: outMin, notes: v.notes || null }));
  return (
    <Dialog open onClose={onClose} title="Add time entry" description="For a missed punch. New entries start as pending."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={inMin === null || outMin === null} loading={save.isPending} onClick={async () => { await save.mutateAsync(undefined); onClose(); }}>Add</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Employee" className="sm:col-span-2" htmlFor="te-emp">
          <SelectInput id="te-emp" value={v.employeeId} onChange={(e) => setV({ ...v, employeeId: e.target.value })}>
            {rows.map((r) => <option key={r.employee.id} value={r.employee.id}>{r.employee.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Date" htmlFor="te-date"><TextInput id="te-date" type="date" max={defaultDate} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        <Field label="Break (min)" htmlFor="te-break"><TextInput id="te-break" type="number" min={0} value={v.breakMinutes} onChange={(e) => setV({ ...v, breakMinutes: Number(e.target.value) })} /></Field>
        <Field label="Clock in" htmlFor="te-in"><TextInput id="te-in" type="time" value={v.clockIn} onChange={(e) => setV({ ...v, clockIn: e.target.value })} /></Field>
        <Field label="Clock out" htmlFor="te-out"><TextInput id="te-out" type="time" value={v.clockOut} onChange={(e) => setV({ ...v, clockOut: e.target.value })} /></Field>
        <Field label="Note" className="sm:col-span-2" htmlFor="te-note"><TextInput id="te-note" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
      <div className="mt-2"><MutationError error={save.error} /></div>
    </Dialog>
  );
}
