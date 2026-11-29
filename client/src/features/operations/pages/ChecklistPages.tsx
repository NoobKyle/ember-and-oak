import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Thermometer, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { PageHeader } from '@/components/ui/PageHeader';
import { useChecklistHistory, useOperationsMutation, useRun, useRuns } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { addDays } from '@/utils/dates';
import { formatDay } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { DoneBy, formatTime, PersonSelect, RunStatusBadge, SopLink } from '../components/common';
import type { RunDetail, RunItem } from '../types';

export function ChecklistsPage() {
  const today = useBusinessDate();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? today;
  const runs = useRuns(date);
  const history = useChecklistHistory({ to: today });
  const go = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });
  return (
    <>
      <PageHeader title="Checklists & logs" subtitle="Opening and closing checklists, cleaning logs and the equipment temperature log. Every item records who did it and when." />
      <div className="mb-4"><LearnPanel topic="temperatureLogs" /></div>
      <Card flush title={<span className="flex items-center gap-2">
        <Button variant="ghost" aria-label="Previous day" icon={<ChevronLeft className="size-4" />} onClick={() => go(addDays(date, -1))} />
        <TextInput aria-label="Date" type="date" className="h-8 w-40" max={today} value={date} onChange={(e) => e.target.value && go(e.target.value)} />
        <Button variant="ghost" aria-label="Next day" disabled={date >= today} icon={<ChevronRight className="size-4" />} onClick={() => go(addDays(date, 1))} />
        <span className="text-sm font-normal text-ink-muted">{formatDay(date, 'long')}</span>
      </span>}>
        <QueryState query={runs} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ClipboardCheck} compact title="No checklists" message={date > today ? 'Checklists open on the day.' : 'The cafe was closed this day.'} />}>
          {(rows) => (
            <DataTable caption="Checklists" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Checklist', cell: (r) => <Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/operations/checklists/${r.id}`}>{r.template.name}</Link> },
              { key: 'p', header: 'Progress', cell: (r) => <span className="tabular text-ink-muted">{r.progress.done} of {r.progress.total}{r.progress.outOfRange > 0 && <Badge tone="critical" className="ml-2"><Thermometer className="size-3" aria-hidden />{r.progress.outOfRange}</Badge>}</span> },
              { key: 'a', header: 'Assigned to', cell: (r) => <span className="text-ink-muted">{r.assignedTo?.name ?? '—'}</span> },
              { key: 'c', header: 'Signed off', cell: (r) => <DoneBy person={r.completedBy} at={r.completedAt} /> },
              { key: 's', header: 'Status', cell: (r) => <RunStatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Completion, last 14 days" flush>
          {history.data ? (
            <DataTable caption="Completion by checklist" rows={history.data.byTemplate} rowKey={(t) => t.id} columns={[
              { key: 'n', header: 'Checklist', cell: (t) => t.name },
              { key: 'c', header: 'Done', numeric: true, cell: (t) => `${t.completed}/${t.runs}` },
              { key: 'm', header: 'Missed', numeric: true, cell: (t) => (t.missed ? <span className="font-medium text-critical">{t.missed}</span> : '0') },
              { key: 'o', header: 'Out of range', numeric: true, cell: (t) => t.outOfRange || '—' },
            ]} />
          ) : <Spinner className="p-4" />}
        </Card>
        <Card className="lg:col-span-2" title="Sign-off history" flush description="Who completed each checklist, and when">
          {history.data ? (
            <div className="max-h-96 overflow-y-auto">
              <DataTable dense caption="Checklist history" rows={history.data.runs} rowKey={(r) => r.id} columns={[
                { key: 'd', header: 'Date', cell: (r) => <Link className="text-accent-strong hover:underline" to={`/operations/checklists/${r.id}`}>{formatDay(r.date, 'short')}</Link> },
                { key: 'n', header: 'Checklist', cell: (r) => r.template.name },
                { key: 'b', header: 'Completed by', cell: (r) => <DoneBy person={r.completedBy} at={r.completedAt} /> },
                { key: 's', header: 'Status', cell: (r) => <RunStatusBadge status={r.status} /> },
              ]} />
            </div>
          ) : <Spinner className="p-4" />}
        </Card>
      </div>
    </>
  );
}

export function ChecklistRunPage() {
  const { id = '' } = useParams();
  const q = useRun(id);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  return <RunView run={q.data} />;
}

function RunView({ run }: { run: RunDetail }) {
  const [actor, setActor] = useState('');
  const [notes, setNotes] = useState('');
  const complete = useOperationsMutation(() => operationsService.completeRun(run.id, { completedById: actor, notes: notes || null }));
  return (
    <>
      <Link to={`/operations/checklists?date=${run.date}`} className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Checklists</Link>
      <PageHeader title={run.template.name} eyebrow={formatDay(run.date, 'long')}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><RunStatusBadge status={run.status} /><span className="text-ink-muted">{run.progress.done} of {run.progress.total} done · assigned to {run.assignedTo?.name ?? '—'}</span>{run.template.sop && <span className="text-ink-muted">· per <SopLink id={run.template.sop.id} docNumber={run.template.sop.docNumber} title={run.template.sop.title} /></span>}</span>} />
      {run.editable && (
        <Card className="mb-4">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
            <PersonSelect id="run-actor" label="Completing as" value={actor} onChange={setActor} defaultId={run.assignedTo?.id} hint="Recorded on each item you check" />
            <div className="text-xs text-ink-muted">{run.progress.canComplete ? 'All required items are done. Sign off to complete the checklist.' : `${run.progress.required - run.progress.doneRequired} required item(s) still open.`}</div>
            <Button variant="primary" icon={<CheckCircle2 className="size-4" />} disabled={!actor || !run.progress.canComplete} loading={complete.isPending} onClick={() => complete.mutate(undefined)}>Sign off checklist</Button>
          </div>
          {run.progress.canComplete && <TextInput className="mt-2" aria-label="Notes for the manager" placeholder="Notes for the manager (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />}
          <div className="mt-2"><MutationError error={complete.error} /></div>
        </Card>
      )}
      {!run.editable && run.status === 'MISSED' && <p className="mb-4 rounded-md bg-critical-soft px-3 py-2 text-sm text-critical">This checklist was not completed on the day and is now locked. Unchecked items are shown below.</p>}
      {run.completedBy && <p className="mb-4 text-sm text-ink-muted">Signed off by <span className="font-medium text-ink">{run.completedBy.name}</span> at {formatTime(run.completedAt!)}.{run.notes && ` “${run.notes}”`}</p>}
      <Card flush>
        <ul className="divide-y divide-line">
          {run.items.map((i) => <ItemRow key={i.id} run={run} item={i} actor={actor} />)}
        </ul>
      </Card>
    </>
  );
}

function ItemRow({ run, item, actor }: { run: RunDetail; item: RunItem; actor: string }) {
  const reading = item.inputType === 'TEMPERATURE' || item.inputType === 'NUMBER';
  const [value, setValue] = useState(item.value === null ? '' : String(item.value));
  const [note, setNote] = useState(item.note ?? '');
  const save = useOperationsMutation((patch: { done?: boolean; value?: number | null }) => operationsService.updateItem(run.id, item.id, { ...patch, note: note || null, completedById: actor }));
  const raise = useOperationsMutation(() => operationsService.raiseMaintenance(run.id, item.id, { reportedById: actor, note: note || null }));
  const num = value === '' ? null : Number(value);
  const outNow = num !== null && ((item.minValue !== null && num < item.minValue) || (item.maxValue !== null && num > item.maxValue));
  const range = reading && (item.minValue !== null || item.maxValue !== null) ? `${item.minValue ?? '–'} to ${item.maxValue ?? '–'}${item.unit ?? ''}` : null;
  const editable = run.editable && Boolean(actor);
  return (
    <li className={`px-4 py-2.5 ${item.outOfRange ? 'bg-critical-soft/40' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {reading ? (
          <span className="flex items-center gap-2">
            <TextInput aria-label={item.label} type="number" step="0.5" className={`h-8 w-24 ${outNow ? 'border-critical' : ''}`} value={value} disabled={!editable} onChange={(e) => setValue(e.target.value)} />
            <span className="w-8 text-xs text-ink-muted">{item.unit}</span>
          </span>
        ) : item.inputType === 'TEXT' ? null : (
          <input type="checkbox" aria-label={item.label} className="size-4 accent-accent" checked={item.done} disabled={!editable || save.isPending} onChange={(e) => save.mutate({ done: e.target.checked })} />
        )}
        <span className="min-w-48 flex-1 text-sm text-ink">{item.label}{!item.required && <span className="ml-1 text-xs text-ink-subtle">(optional)</span>}{range && <span className="ml-2 text-xs text-ink-subtle">{range}</span>}</span>
        {item.outOfRange && <Badge tone="critical"><Thermometer className="size-3" aria-hidden />Out of range</Badge>}
        <span className="text-xs">{item.done ? <DoneBy person={item.completedBy} at={item.completedAt} /> : <span className="text-ink-subtle">Not done</span>}</span>
      </div>
      {(reading || item.inputType === 'TEXT') && editable && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-0 sm:pl-8">
          <TextInput aria-label={`Note for ${item.label}`} className="h-8 min-w-60 flex-1" placeholder={outNow ? 'Required: what did you do about it?' : 'Note (optional)'} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button disabled={(reading && num === null) || (outNow && note.trim().length < 3)} loading={save.isPending} onClick={() => save.mutate(reading ? { value: num, done: true } : { done: note.trim().length > 0 })}>Save</Button>
        </div>
      )}
      {!editable && item.note && <p className="mt-1 text-xs text-ink-muted">“{item.note}”</p>}
      {item.outOfRange && item.asset && (
        <p className="mt-1 text-xs">
          {item.maintenanceTaskId
            ? <Link className="inline-flex items-center gap-1 font-medium text-accent-strong hover:underline" to={`/operations/maintenance/${item.maintenanceTaskId}`}><Wrench className="size-3.5" />Maintenance request open</Link>
            : actor && <Button variant="ghost" icon={<Wrench className="size-3.5" />} loading={raise.isPending} onClick={() => raise.mutate(undefined)}>Raise maintenance request for {item.asset.assetTag}</Button>}
        </p>
      )}
      <MutationError error={save.error ?? raise.error} />
    </li>
  );
}
