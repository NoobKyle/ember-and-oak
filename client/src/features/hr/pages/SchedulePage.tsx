import { clockToMinutes, minutesToClock, SHIFT_STATIONS } from '@ember/shared';
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useHrMutation, useSchedule } from '@/hooks/useHr';
import { hrService } from '@/services/hrService';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { formatMinutes, formatRange, shiftWeek, weekOf } from '../components/common';
import type { WeekSchedule } from '../types';

type ShiftDraft = { id?: string; employeeId: string; date: string; start: string; end: string; breakMinutes: number; station: string };

export function SchedulePage() {
  const today = useBusinessDate();
  const [params, setParams] = useSearchParams();
  const week = params.get('week') ?? weekOf(today);
  const q = useSchedule(week);
  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const copy = useHrMutation(() => hrService.copyWeek(shiftWeek(week, -1), week));
  const go = (w: string) => setParams({ week: w }, { replace: true });

  return (
    <>
      <PageHeader title="Schedule" subtitle={q.data ? `Week of ${formatDay(q.data.weekStart)}` : 'Weekly shifts'}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <Button aria-label="Previous week" icon={<ChevronLeft className="size-4" />} onClick={() => go(shiftWeek(week, -1))} />
            <Button onClick={() => go(weekOf(today))}>This week</Button>
            <Button aria-label="Next week" icon={<ChevronRight className="size-4" />} onClick={() => go(shiftWeek(week, 1))} />
            <Button icon={<Copy className="size-4" />} loading={copy.isPending} onClick={async () => { const r = await copy.mutateAsync(undefined); setNotice(`Copied ${r.created} shift${r.created === 1 ? '' : 's'} from last week${r.skipped ? ` (${r.skipped} skipped as overlaps)` : ''}.`); }}>Copy last week</Button>
          </span>
        } />
      {notice && <p className="mb-3 rounded-md bg-good-soft px-3 py-2 text-sm text-good">{notice}</p>}
      <MutationError error={copy.error} />
      {q.isError ? <ErrorMessage error={q.error} /> : !q.data ? <Skeleton className="h-96 w-full" /> : (
        <>
          <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-muted">
            <span>Scheduled <strong className="text-ink">{formatMinutes(q.data.totals.minutes)}</strong></span>
            <span>Est. hourly labor <Money cents={q.data.totals.laborCostCents} decimals={false} strong className="text-ink" /> <span className="text-xs">(excl. salaried &amp; taxes)</span></span>
            <span className="inline-flex items-center gap-1">Overtime over 40 h/week is flagged <LearnTip topic="overtime" /></span>
          </div>
          <Grid data={q.data} today={today} onAdd={(employeeId, date) => setDraft({ employeeId, date, start: '07:00', end: '13:00', breakMinutes: 0, station: 'Bar' })}
            onEdit={(s) => setDraft({ id: s.id, employeeId: s.employeeId, date: s.date, start: minutesToClock(s.startMinute), end: minutesToClock(s.endMinute), breakMinutes: s.breakMinutes, station: s.station ?? '' })} />
        </>
      )}
      {draft && q.data && <ShiftDialog draft={draft} employees={q.data.employees} onClose={() => setDraft(null)} onWarning={setNotice} />}
    </>
  );
}

function Grid({ data, today, onAdd, onEdit }: { data: WeekSchedule; today: string; onAdd: (employeeId: string, date: string) => void; onEdit: (s: WeekSchedule['shifts'][number]) => void }) {
  const onLeave = (employeeId: string, day: string) => data.leave.find((l) => l.employeeId === employeeId && l.startDate <= day && l.endDate >= day);
  return (
    <Card flush>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed text-xs">
          <thead>
            <tr className="border-b border-line bg-surface-muted text-ink-muted">
              <th className="w-48 px-3 py-2 text-left font-medium">Employee</th>
              {data.days.map((d) => (
                <th key={d} className={cn('px-1 py-2 text-left font-medium', d === today && 'text-accent-strong')}>
                  {new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} {formatDay(d, 'short').split(' ')[1]}
                </th>
              ))}
              <th className="w-20 px-3 py-2 text-right font-medium">Hours</th>
            </tr>
          </thead>
          <tbody>
            {data.employees.map((e) => (
              <tr key={e.id} className="border-b border-line align-top">
                <td className="px-3 py-2">
                  <p className="truncate text-sm font-medium text-ink">{e.name}</p>
                  <p className="truncate text-ink-muted">{e.jobTitle}{e.status === 'ONBOARDING' && ' · starting'}</p>
                </td>
                {data.days.map((d) => {
                  const shifts = data.shifts.filter((s) => s.employeeId === e.id && s.date === d);
                  const leave = onLeave(e.id, d);
                  return (
                    <td key={d} className={cn('group px-1 py-1.5', d === today && 'bg-accent-soft/30')}>
                      <div className="space-y-1">
                        {leave && <Badge tone="neutral">{leave.type === 'SICK' ? 'Sick' : 'Time off'}</Badge>}
                        {shifts.map((s) => (
                          <button key={s.id} type="button" onClick={() => onEdit(s)}
                            className={cn('block w-full rounded border px-1.5 py-1 text-left hover:border-accent', leave ? 'border-warning/50 bg-warning-soft' : 'border-line bg-surface-muted')}>
                            <span className="block font-medium tabular text-ink">{formatRange(s.startMinute, s.endMinute)}</span>
                            <span className="block text-ink-muted">{s.station}{s.breakMinutes ? ` · ${s.breakMinutes}m break` : ''}</span>
                          </button>
                        ))}
                        <button type="button" onClick={() => onAdd(e.id, d)} aria-label={`Add shift for ${e.name} on ${d}`}
                          className="hidden w-full items-center justify-center rounded border border-dashed border-line py-0.5 text-ink-subtle hover:border-accent hover:text-accent-strong group-hover:flex focus:flex">
                          <Plus className="size-3" />
                        </button>
                      </div>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right">
                  <span className={cn('tabular', e.overtimeRisk && 'font-semibold text-serious')}>{formatMinutes(e.scheduledMinutes)}</span>
                  {e.overtimeRisk && <span className="block text-[10px] text-serious">over 40h</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong font-medium text-ink-muted">
              <td className="px-3 py-2">Daily total</td>
              {data.totals.byDay.map((m, i) => <td key={i} className="px-1 py-2 tabular">{formatMinutes(m)}</td>)}
              <td className="px-3 py-2 text-right tabular text-ink">{formatMinutes(data.totals.minutes)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

function ShiftDialog({ draft, employees, onClose, onWarning }: { draft: ShiftDraft; employees: WeekSchedule['employees']; onClose: () => void; onWarning: (w: string | null) => void }) {
  const [v, setV] = useState(draft);
  const start = clockToMinutes(v.start);
  const end = clockToMinutes(v.end);
  const body = { employeeId: v.employeeId, date: v.date, startMinute: start ?? 0, endMinute: end ?? 0, breakMinutes: v.breakMinutes, station: v.station || null };
  const save = useHrMutation(() => (v.id ? hrService.updateShift(v.id, body) : hrService.createShift(body)));
  const del = useHrMutation(() => hrService.deleteShift(v.id!));
  const name = employees.find((e) => e.id === v.employeeId)?.name ?? '';
  const valid = start !== null && end !== null && end > start;
  return (
    <Dialog open onClose={onClose} title={v.id ? `Edit shift · ${name}` : `New shift · ${name}`} description={formatDay(v.date, 'long')}
      footer={
        <>
          {v.id && <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={async () => { await del.mutateAsync(undefined); onClose(); }} className="mr-auto">Delete</Button>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} loading={save.isPending} onClick={async () => {
            const r = (await save.mutateAsync(undefined)) as { warning?: string | null } | undefined;
            onWarning(r && 'warning' in r ? r.warning ?? null : null);
            onClose();
          }}>Save shift</Button>
        </>
      }>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" htmlFor="sh-date"><TextInput id="sh-date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        <Field label="Station" htmlFor="sh-station">
          <SelectInput id="sh-station" value={v.station} onChange={(e) => setV({ ...v, station: e.target.value })}>
            <option value="">—</option>{SHIFT_STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </SelectInput>
        </Field>
        <Field label="Start" htmlFor="sh-start"><TextInput id="sh-start" type="time" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} /></Field>
        <Field label="End" htmlFor="sh-end"><TextInput id="sh-end" type="time" value={v.end} onChange={(e) => setV({ ...v, end: e.target.value })} /></Field>
        <Field label="Unpaid break (minutes)" htmlFor="sh-break"><TextInput id="sh-break" type="number" min={0} max={120} value={v.breakMinutes} onChange={(e) => setV({ ...v, breakMinutes: Number(e.target.value) })} /></Field>
        <div className="self-end text-sm text-ink-muted">{valid ? `${formatMinutes(end! - start! - v.breakMinutes)} paid` : 'End must be after start'}</div>
      </div>
      <div className="mt-2"><MutationError error={save.error ?? del.error} /></div>
    </Dialog>
  );
}
