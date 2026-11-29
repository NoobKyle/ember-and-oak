import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { useDepartments } from '@/hooks/useCompany';
import { useOperationsMutation } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { MutationError } from '@/features/finance/components/common';
import type { SopContent, SopDetail } from '../types';
import { PersonSelect } from './common';

type Mode = { kind: 'create' } | { kind: 'revise'; sop: SopDetail } | { kind: 'edit'; sop: SopDetail };
type Step = { text: string; note: string };

const move = <T,>(list: T[], i: number, d: -1 | 1) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  return copy;
};

/** Create an SOP, start a new revision of an approved one, or edit the open draft. */
export function SopEditorDialog({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const navigate = useNavigate();
  const departments = useDepartments({});
  const base: SopContent | null = mode.kind === 'create' ? null : mode.kind === 'edit' ? mode.sop.pending : mode.sop.current ?? mode.sop.pending;
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [authorId, setAuthorId] = useState('');
  const [purpose, setPurpose] = useState(base?.purpose ?? '');
  const [scope, setScope] = useState(base?.scope ?? '');
  const [roles, setRoles] = useState(base?.responsibilities ?? [{ role: '', duty: '' }]);
  const [materials, setMaterials] = useState((base?.materials ?? []).join('\n'));
  const [steps, setSteps] = useState<Step[]>(base?.steps.map((s) => ({ text: s.text, note: s.note ?? '' })) ?? [{ text: '', note: '' }, { text: '', note: '' }]);
  const [summary, setSummary] = useState(mode.kind === 'edit' ? mode.sop.pending?.changeSummary ?? '' : mode.kind === 'create' ? 'First issue.' : '');
  const content = {
    purpose, scope, responsibilities: roles.filter((r) => r.role.trim() && r.duty.trim()),
    materials: materials.split('\n').map((m) => m.trim()).filter(Boolean),
    steps: steps.filter((s) => s.text.trim()).map((s) => ({ text: s.text.trim(), note: s.note.trim() || null })), changeSummary: summary,
  };
  const run = useOperationsMutation(async () => {
    if (mode.kind === 'create') return operationsService.createSop({ ...content, title, departmentId: departmentId || null, ownerId, authorId });
    if (mode.kind === 'revise') return operationsService.reviseSop(mode.sop.id, { ...content, authorId });
    return operationsService.updateDraft(mode.sop.id, content);
  });
  const valid = purpose.trim().length >= 10 && scope.trim().length >= 5 && content.responsibilities.length > 0 && content.steps.length >= 2 && summary.trim().length >= 3
    && (mode.kind !== 'create' || (title.trim().length >= 3 && ownerId && authorId)) && (mode.kind !== 'revise' || authorId);
  const heading = mode.kind === 'create' ? 'New SOP' : mode.kind === 'revise' ? `Revise ${mode.sop.docNumber}` : `Edit draft revision ${mode.sop.pending?.revision ?? ''}`;
  return (
    <Dialog open onClose={onClose} size="lg" title={heading}
      description={mode.kind === 'revise' ? `Starts revision ${(mode.sop.revisions[0]?.revision ?? 0) + 1}. Revision ${mode.sop.current?.revision ?? ''} stays in force until the new one is approved.` : 'Drafts are submitted for review and approved by a manager before they take effect.'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} loading={run.isPending} onClick={async () => { const s = await run.mutateAsync(undefined); onClose(); if (mode.kind === 'create') navigate(`/operations/sops/${s.id}`); }}>Save draft</Button></>}>
      {mode.kind === 'create' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field className="sm:col-span-2" label="Title" htmlFor="sop-title"><TextInput id="sop-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Catering order preparation" /></Field>
          <Field label="Department" htmlFor="sop-dept" hint="Sets the document ID prefix"><SelectInput id="sop-dept" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}><option value="">General</option>{departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectInput></Field>
          <PersonSelect id="sop-owner" label="Document owner" value={ownerId} onChange={setOwnerId} />
        </div>
      )}
      {mode.kind !== 'edit' && <div className="mt-3"><PersonSelect id="sop-author" label="Author" value={authorId} onChange={setAuthorId} hint="A different manager must approve it" /></div>}
      <Field className="mt-3" label="Purpose" htmlFor="sop-purpose"><TextArea id="sop-purpose" rows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
      <Field className="mt-3" label="Scope" htmlFor="sop-scope"><TextArea id="sop-scope" rows={2} value={scope} onChange={(e) => setScope(e.target.value)} /></Field>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">Responsibilities</legend>
        <div className="mt-2 space-y-2">
          {roles.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <TextInput aria-label={`Role ${i + 1}`} placeholder="Role" value={r.role} onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} />
              <TextInput aria-label={`Duty ${i + 1}`} placeholder="What they are responsible for" value={r.duty} onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, duty: e.target.value } : x)))} />
              <Button variant="ghost" aria-label="Remove role" icon={<Trash2 className="size-4" />} onClick={() => setRoles(roles.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button icon={<Plus className="size-4" />} onClick={() => setRoles([...roles, { role: '', duty: '' }])}>Add role</Button>
        </div>
      </fieldset>

      <Field className="mt-4" label="Required materials" htmlFor="sop-mat" hint="One per line"><TextArea id="sop-mat" rows={3} value={materials} onChange={(e) => setMaterials(e.target.value)} /></Field>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">Step-by-step instructions</legend>
        <ol className="mt-2 space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[2rem_1fr_auto]">
              <span className="tabular pt-1.5 text-sm text-ink-muted">{i + 1}.</span>
              <span className="space-y-1">
                <TextInput aria-label={`Step ${i + 1}`} value={s.text} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                <TextInput aria-label={`Note for step ${i + 1}`} className="h-7 text-xs" placeholder="Note or warning (optional)" value={s.note} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
              </span>
              <span className="flex gap-0.5">
                <Button variant="ghost" aria-label="Move up" icon={<ArrowUp className="size-4" />} onClick={() => setSteps(move(steps, i, -1))} />
                <Button variant="ghost" aria-label="Move down" icon={<ArrowDown className="size-4" />} onClick={() => setSteps(move(steps, i, 1))} />
                <Button variant="ghost" aria-label="Remove step" icon={<Trash2 className="size-4" />} onClick={() => setSteps(steps.filter((_, j) => j !== i))} />
              </span>
            </li>
          ))}
        </ol>
        <Button className="mt-2" icon={<Plus className="size-4" />} onClick={() => setSteps([...steps, { text: '', note: '' }])}>Add step</Button>
      </fieldset>
      <Field className="mt-4" label="What changed" htmlFor="sop-summary" hint="Shown in the revision history"><TextInput id="sop-summary" value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
