import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { useEmployees } from '@/hooks/useHr';
import { useAssets } from '@/hooks/useInventory';
import { useOperationsMutation } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import type { IncidentDetail, IncidentStatus } from '../types';
import { INCIDENT_CATEGORY_LABELS, PersonSelect } from './common';

type Person = { employeeId: string; name: string; role: string; injured: boolean; notes: string };

export function ReportIncidentDialog({ onClose }: { onClose: () => void }) {
  const today = useBusinessDate();
  const navigate = useNavigate();
  const assets = useAssets({});
  const staff = useEmployees({ status: 'ACTIVE' });
  const [f, setF] = useState({
    date: today, time: '12:00', category: 'OTHER', severity: 'LOW', title: '', location: '', description: '', immediateAction: '', reportedById: '',
    assetId: '', insuranceNotified: false, openMaintenance: false,
  });
  const [people, setPeople] = useState<Person[]>([]);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const run = useOperationsMutation(() => operationsService.createIncident({
    occurredAt: `${f.date}T${f.time}`, category: f.category, severity: f.severity, title: f.title, location: f.location || null, description: f.description,
    immediateAction: f.immediateAction || null, reportedById: f.reportedById, assetId: f.assetId || null, insuranceNotified: f.insuranceNotified,
    openMaintenance: f.openMaintenance, people: people.map((p) => ({ employeeId: p.employeeId || null, name: p.employeeId ? null : p.name, role: p.role, injured: p.injured, notes: p.notes || null })),
  }));
  const valid = f.title.trim().length >= 3 && f.description.trim().length >= 10 && f.reportedById;
  return (
    <Dialog open onClose={onClose} size="lg" title="Report an incident" description="Record it while it is fresh: what happened, when, who was involved and what you did straight away. A manager investigates and closes it."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} loading={run.isPending} onClick={async () => { const i = await run.mutateAsync(undefined); onClose(); navigate(`/operations/incidents/${i.id}`); }}>Submit report</Button></>}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Date" htmlFor="in-date"><TextInput id="in-date" type="date" max={today} value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Time" htmlFor="in-time"><TextInput id="in-time" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></Field>
        <Field label="Category" htmlFor="in-cat"><SelectInput id="in-cat" value={f.category} onChange={(e) => set({ category: e.target.value })}>{Object.entries(INCIDENT_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SelectInput></Field>
        <Field label="Severity" htmlFor="in-sev"><SelectInput id="in-sev" value={f.severity} onChange={(e) => set({ severity: e.target.value })}>{['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</SelectInput></Field>
        <Field className="sm:col-span-2" label="Short title" htmlFor="in-title"><TextInput id="in-title" value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Customer slipped near restrooms" /></Field>
        <Field label="Where" htmlFor="in-loc"><TextInput id="in-loc" value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="Front bar" /></Field>
        <PersonSelect id="in-by" label="Reported by" value={f.reportedById} onChange={(v) => set({ reportedById: v })} />
      </div>
      <Field className="mt-3" label="What happened" htmlFor="in-desc"><TextArea id="in-desc" rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      <Field className="mt-3" label="Immediate action taken" htmlFor="in-act"><TextArea id="in-act" rows={2} value={f.immediateAction} onChange={(e) => set({ immediateAction: e.target.value })} /></Field>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">People involved and witnesses</legend>
        <div className="mt-2 space-y-2">
          {people.map((p, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1.4fr_1fr_auto_1.4fr_auto]">
              <Field label="Employee or name" htmlFor={`pp-${i}`}>
                <SelectInput id={`pp-${i}`} value={p.employeeId} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, employeeId: e.target.value } : x)))}>
                  <option value="">Not an employee (enter name)</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </SelectInput>
                {!p.employeeId && <TextInput aria-label="Name" className="mt-1" value={p.name} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="e.g. Customer (details on file)" />}
              </Field>
              <Field label="Role" htmlFor={`pr-${i}`}><SelectInput id={`pr-${i}`} value={p.role} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}>{['EMPLOYEE', 'CUSTOMER', 'VENDOR', 'WITNESS'].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</SelectInput></Field>
              <label className="mb-2 flex items-center gap-1.5 text-sm"><input type="checkbox" className="accent-accent" checked={p.injured} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, injured: e.target.checked } : x)))} />Injured</label>
              <Field label="Notes" htmlFor={`pn-${i}`}><TextInput id={`pn-${i}`} value={p.notes} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, notes: e.target.value } : x)))} /></Field>
              <Button variant="ghost" aria-label="Remove person" icon={<Trash2 className="size-4" />} onClick={() => setPeople(people.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button icon={<Plus className="size-4" />} onClick={() => setPeople([...people, { employeeId: '', name: '', role: 'EMPLOYEE', injured: false, notes: '' }])}>Add person</Button>
        </div>
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Equipment involved" htmlFor="in-asset"><SelectInput id="in-asset" value={f.assetId} onChange={(e) => set({ assetId: e.target.value, openMaintenance: e.target.value ? f.openMaintenance : false })}><option value="">None</option>{assets.data?.map((a) => <option key={a.id} value={a.id}>{a.assetTag} {a.name}</option>)}</SelectInput></Field>
        <div className="space-y-1.5 pt-6 text-sm">
          {f.assetId && <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={f.openMaintenance} onChange={(e) => set({ openMaintenance: e.target.checked })} />Open a maintenance request for it</label>}
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={f.insuranceNotified} onChange={(e) => set({ insuranceNotified: e.target.checked })} />Insurer has been notified</label>
        </div>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

/** Root cause, corrective action and follow-up. */
export function InvestigationDialog({ incident, onClose }: { incident: IncidentDetail; onClose: () => void }) {
  const [f, setF] = useState({
    rootCause: incident.rootCause ?? '', correctiveAction: incident.correctiveAction ?? '', followUpRequired: incident.followUpRequired ?? '',
    followUpDue: incident.followUpDue ?? '', followUpAssigneeId: incident.followUpTask?.assignedTo?.id ?? '', insuranceNotified: incident.insuranceNotified, severity: incident.severity,
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const run = useOperationsMutation(() => operationsService.updateIncident(incident.id, {
    rootCause: f.rootCause || null, correctiveAction: f.correctiveAction || null, insuranceNotified: f.insuranceNotified, severity: f.severity,
    ...(f.followUpRequired && { followUpRequired: f.followUpRequired, followUpDue: f.followUpDue || null, followUpAssigneeId: f.followUpAssigneeId || null }),
  }));
  const needsDue = Boolean(f.followUpRequired) && !incident.followUpTask && !f.followUpDue;
  return (
    <Dialog open onClose={onClose} size="lg" title={`Investigate ${incident.number}`} description="Find the cause, fix it (often an SOP change) and set a follow-up to check the fix worked."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={needsDue} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Save investigation</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Severity" htmlFor="iv-sev"><SelectInput id="iv-sev" value={f.severity} onChange={(e) => set({ severity: e.target.value as typeof f.severity })}>{['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</SelectInput></Field>
        <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" className="accent-accent" checked={f.insuranceNotified} onChange={(e) => set({ insuranceNotified: e.target.checked })} />Insurer notified</label>
      </div>
      <Field className="mt-3" label="Root cause" htmlFor="iv-root"><TextArea id="iv-root" rows={2} value={f.rootCause} onChange={(e) => set({ rootCause: e.target.value })} /></Field>
      <Field className="mt-3" label="Corrective action" htmlFor="iv-fix" hint="Required before the incident can be closed"><TextArea id="iv-fix" rows={3} value={f.correctiveAction} onChange={(e) => set({ correctiveAction: e.target.value })} /></Field>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field className="sm:col-span-3" label="Follow-up required" htmlFor="iv-fu" hint={incident.followUpTask ? `Tracked as task ${incident.followUpTask.number}` : 'Creates an operational task'}>
          <TextInput id="iv-fu" value={f.followUpRequired} disabled={Boolean(incident.followUpTask)} onChange={(e) => set({ followUpRequired: e.target.value })} placeholder="e.g. Check the fridge holds 41°F for 3 days" />
        </Field>
        {f.followUpRequired && (
          <>
            <Field label="Due" htmlFor="iv-due" error={needsDue ? 'Set a due date' : undefined}><TextInput id="iv-due" type="date" value={f.followUpDue} onChange={(e) => set({ followUpDue: e.target.value })} /></Field>
            <div className="sm:col-span-2"><PersonSelect id="iv-who" label="Assign to" value={f.followUpAssigneeId} onChange={(v) => set({ followUpAssigneeId: v })} allowNone="Unassigned" /></div>
          </>
        )}
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

const NEXT: Record<IncidentStatus, IncidentStatus[]> = {
  OPEN: ['INVESTIGATING', 'ACTION_REQUIRED', 'CLOSED'], INVESTIGATING: ['ACTION_REQUIRED', 'CLOSED'], ACTION_REQUIRED: ['INVESTIGATING', 'CLOSED'], CLOSED: ['INVESTIGATING'],
};

export function IncidentStatusDialog({ incident, onClose }: { incident: IncidentDetail; onClose: () => void }) {
  const [status, setStatus] = useState<IncidentStatus>(NEXT[incident.status][NEXT[incident.status].length - 1]!);
  const [actor, setActor] = useState('');
  const [note, setNote] = useState('');
  const closing = status === 'CLOSED' || incident.status === 'CLOSED';
  const run = useOperationsMutation(() => operationsService.setIncidentStatus(incident.id, { status, actorEmployeeId: actor, note: note || null }));
  return (
    <Dialog open onClose={onClose} title={`Update ${incident.number}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!actor || (status === 'CLOSED' && Boolean(incident.closeBlocker))} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>{status === 'CLOSED' ? 'Close incident' : incident.status === 'CLOSED' ? 'Reopen' : 'Update status'}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New status" htmlFor="is-st"><SelectInput id="is-st" value={status} onChange={(e) => setStatus(e.target.value as IncidentStatus)}>{NEXT[incident.status].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</SelectInput></Field>
        <PersonSelect id="is-by" label={closing ? 'Manager' : 'Updated by'} value={actor} onChange={setActor} managersOnly={closing} />
      </div>
      {status === 'CLOSED' && incident.closeBlocker && <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">{incident.closeBlocker}.</p>}
      <Field className="mt-3" label="Note" htmlFor="is-note"><TextInput id="is-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
