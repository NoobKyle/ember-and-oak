import { CheckCircle2, ListTodo, Play, Plus, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useOperationsMutation, useTask, useTasks } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { formatDay, humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { DefRow, DoneBy, History, PersonSelect, PRIORITY_TONE, TaskStatusBadge } from '../components/common';
import type { OpsTask } from '../types';

type Action = 'start' | 'complete' | 'cancel' | 'reopen';
const SOURCE_LINK: Record<string, (id: string) => string> = { INCIDENT: (id) => `/operations/incidents/${id}` };

export function TasksPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<'OUTSTANDING' | 'DONE' | ''>('OUTSTANDING');
  const overdue = Boolean(params.get('overdue'));
  const open = params.get('task');
  const [creating, setCreating] = useState(false);
  const list = useTasks({ status: status || undefined, overdue: overdue || undefined });
  const setParam = (k: string, v: string | null) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  return (
    <>
      <PageHeader title="Operational tasks" subtitle="One-off work assigned to the team. Completing a task records who did it and when."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New task</Button>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
          <Segmented label="Status" value={status} onChange={setStatus} options={[{ value: 'OUTSTANDING', label: 'Open' }, { value: 'DONE', label: 'Done' }, { value: '', label: 'All' }]} />
          <label className="flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" className="accent-accent" checked={overdue} onChange={(e) => setParam('overdue', e.target.checked ? '1' : null)} />Overdue only</label>
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ListTodo} compact title="No tasks" />}>
          {(rows) => (
            <DataTable caption="Tasks" rows={rows} rowKey={(t) => t.id} columns={[
              { key: 'n', header: 'Task', cell: (t) => <button type="button" className="text-left font-medium text-ink hover:text-accent-strong hover:underline" onClick={() => setParam('task', t.id)}><span className="tabular mr-1.5 text-accent-strong">{t.number}</span>{t.title}</button> },
              { key: 'a', header: 'Assigned to', cell: (t) => <span className="text-ink-muted">{t.assignedTo?.name ?? 'Unassigned'}</span> },
              { key: 'd', header: 'Due', cell: (t) => <span className={t.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(t.dueDate, 'short')}{t.isOverdue && <span className="block text-xs">{t.daysOverdue} days overdue</span>}</span> },
              { key: 'p', header: 'Priority', cell: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{humanize(t.priority)}</Badge> },
              { key: 'c', header: 'Completed', cell: (t) => <DoneBy person={t.completedBy} at={t.completedAt} /> },
              { key: 's', header: 'Status', cell: (t) => <TaskStatusBadge status={t.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <NewTaskDialog onClose={() => setCreating(false)} />}
      {open && <TaskDialog id={open} onClose={() => setParam('task', null)} />}
    </>
  );
}

function NewTaskDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const [f, setF] = useState({ title: '', description: '', assignedToId: '', dueDate: today, priority: 'MEDIUM' });
  const run = useOperationsMutation(() => operationsService.createTask({ ...f, description: f.description || null, assignedToId: f.assignedToId || null }));
  return (
    <Dialog open onClose={onClose} title="New task" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={f.title.trim().length < 3} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Create task</Button></>}>
      <Field label="Task" htmlFor="tk-title"><TextInput id="tk-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Replace patio umbrella bases" /></Field>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3"><PersonSelect id="tk-who" label="Assign to" value={f.assignedToId} onChange={(v) => setF({ ...f, assignedToId: v })} allowNone="Unassigned" /></div>
        <Field label="Due" htmlFor="tk-due"><TextInput id="tk-due" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
        <Field label="Priority" htmlFor="tk-pri"><SelectInput id="tk-pri" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{['LOW', 'MEDIUM', 'HIGH'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</SelectInput></Field>
      </div>
      <Field className="mt-3" label="Details" htmlFor="tk-desc"><TextArea id="tk-desc" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

const ACTIONS: Record<OpsTask['status'], Array<{ action: Action; label: string; icon: React.ReactNode; primary?: boolean }>> = {
  OPEN: [{ action: 'start', label: 'Start', icon: <Play className="size-4" /> }, { action: 'complete', label: 'Mark complete', icon: <CheckCircle2 className="size-4" />, primary: true }, { action: 'cancel', label: 'Cancel task', icon: <XCircle className="size-4" /> }],
  IN_PROGRESS: [{ action: 'complete', label: 'Mark complete', icon: <CheckCircle2 className="size-4" />, primary: true }, { action: 'cancel', label: 'Cancel task', icon: <XCircle className="size-4" /> }],
  DONE: [{ action: 'reopen', label: 'Reopen', icon: <RotateCcw className="size-4" /> }],
  CANCELLED: [{ action: 'reopen', label: 'Reopen', icon: <RotateCcw className="size-4" /> }],
};

function TaskDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useTask(id);
  const [actor, setActor] = useState('');
  const [note, setNote] = useState('');
  const act = useOperationsMutation((action: Action) => operationsService.actOnTask(id, { action, actorEmployeeId: actor, note: note || null }));
  const t = q.data;
  return (
    <Dialog open onClose={onClose} size="lg" title={t ? `${t.number} · ${t.title}` : 'Task'}
      footer={t && <>{ACTIONS[t.status].map((a) => <Button key={a.action} variant={a.primary ? 'primary' : 'secondary'} icon={a.icon} disabled={!actor} loading={act.isPending && act.variables === a.action} onClick={async () => { await act.mutateAsync(a.action); setNote(''); }}>{a.label}</Button>)}</>}>
      {!t ? <Spinner /> : (
        <>
          {t.description && <p className="mb-3 text-sm text-ink">{t.description}</p>}
          <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <DefRow label="Status"><TaskStatusBadge status={t.status} /></DefRow>
            <DefRow label="Priority">{humanize(t.priority)}</DefRow>
            <DefRow label="Assigned to">{t.assignedTo?.name ?? 'Unassigned'}</DefRow>
            <DefRow label="Due"><span className={t.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(t.dueDate)}</span></DefRow>
            <DefRow label="Created by">{t.createdBy?.name ?? '—'}</DefRow>
            <DefRow label="Completed"><DoneBy person={t.completedBy} at={t.completedAt} /></DefRow>
            {SOURCE_LINK[t.source] && t.sourceId && <DefRow label="From"><Link className="text-accent-strong hover:underline" to={SOURCE_LINK[t.source]!(t.sourceId)}>{humanize(t.source)}</Link></DefRow>}
          </dl>
          {t.completionNote && <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-sm">{t.completionNote}</p>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <PersonSelect id="tk-actor" label="Acting as" value={actor} onChange={setActor} defaultId={t.assignedTo?.id} />
            <Field label="Note" htmlFor="tk-note"><TextInput id="tk-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done (optional)" /></Field>
          </div>
          <MutationError error={act.error} />
          {t.history && <div className="mt-4"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">History</p><History rows={t.history} /></div>}
        </>
      )}
    </Dialog>
  );
}
