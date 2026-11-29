import { Archive, ArrowLeft, BookOpen, CheckCircle2, FilePen, MessageSquareWarning, Plus, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useOperationsMutation, useSop, useSops } from '@/hooks/useOperations';
import { operationsService } from '@/services/operationsService';
import { formatDay, humanize } from '@/utils/format';
import { MutationError } from '@/features/finance/components/common';
import { DefRow, PersonSelect, SopLink, SopStatusBadge } from '../components/common';
import { SopEditorDialog } from '../components/SopEditor';
import type { SopDetail, SopRevision } from '../types';

export function SopsPage() {
  const [filter, setFilter] = useState<'' | 'APPROVED' | 'IN_REVIEW' | 'DRAFT' | 'ARCHIVED'>('');
  const [q, setQ] = useState('');
  const list = useSops({ status: filter || undefined, q: q || undefined });
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Standard operating procedures" subtitle="The written way the cafe does recurring work, with numbered revisions and manager approval"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New SOP</Button>} />
      <div className="mb-4 grid gap-3 md:grid-cols-2"><LearnPanel topic="whySops" /><LearnPanel topic="sopRevisions" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Status" value={filter} onChange={setFilter} options={[{ value: '', label: 'Active' }, { value: 'APPROVED', label: 'Approved' }, { value: 'IN_REVIEW', label: 'In review' }, { value: 'DRAFT', label: 'Draft' }, { value: 'ARCHIVED', label: 'Archived' }]} />
          <TextInput aria-label="Search SOPs" className="h-8 w-56" placeholder="Search title or ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={BookOpen} compact title="No SOPs" />}>
          {(rows) => (
            <DataTable caption="SOP library" rows={rows} rowKey={(s) => s.id} columns={[
              { key: 'n', header: 'Document', cell: (s) => <SopLink id={s.id} docNumber={s.docNumber} title={s.title} /> },
              { key: 'd', header: 'Department', cell: (s) => <span className="text-ink-muted">{s.department?.name ?? 'General'}</span> },
              { key: 'o', header: 'Owner', cell: (s) => <span className="text-ink-muted">{s.owner?.name ?? '—'}</span> },
              { key: 'r', header: 'Revision', cell: (s) => <span className="tabular">{s.revision ? `Rev ${s.revision}` : '—'}{s.pending && <span className="block text-xs text-ink-muted">Rev {s.pending.revision} {humanize(s.pending.status).toLowerCase()}</span>}</span> },
              { key: 'u', header: 'Last updated', cell: (s) => <span className="text-ink-muted">{formatDay(s.lastUpdated, 'short')}</span> },
              { key: 'v', header: 'Next review', cell: (s) => (s.nextReviewOn ? <span className={s.reviewOverdue ? 'font-medium text-critical' : 'text-ink-muted'}>{formatDay(s.nextReviewOn, 'short')}{s.reviewOverdue && <span className="block text-xs">Overdue</span>}</span> : '—') },
              { key: 's', header: 'Approval status', cell: (s) => <SopStatusBadge status={s.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {creating && <SopEditorDialog mode={{ kind: 'create' }} onClose={() => setCreating(false)} />}
    </>
  );
}

type DialogKind = 'revise' | 'edit' | 'submit' | 'review' | 'confirm' | 'archive' | 'restore';

export function SopPage() {
  const { id = '' } = useParams();
  const q = useSop(id);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  const s = q.data;
  const shown = (viewing !== null ? s.revisions.find((r) => r.revision === viewing) : null) ?? s.current ?? s.pending ?? s.revisions[0]!;
  const archived = s.status === 'ARCHIVED';
  const pending = s.pending;
  return (
    <>
      <Link to="/operations/sops" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />SOPs</Link>
      <PageHeader title={s.title} eyebrow={`${s.docNumber} · ${s.department?.name ?? 'General'}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><SopStatusBadge status={s.status} />{s.current && <span className="text-ink-muted">Rev {s.current.revision}, effective {formatDay(s.current.effectiveOn!)}</span>}{pending && <Badge tone="warning">Rev {pending.revision} {humanize(pending.status).toLowerCase()}</Badge>}</span>}
        actions={
          <span className="flex flex-wrap gap-2">
            {!archived && !pending && s.current && <Button icon={<FilePen className="size-4" />} onClick={() => setDialog('revise')}>New revision</Button>}
            {!archived && pending && pending.status !== 'IN_REVIEW' && <><Button icon={<FilePen className="size-4" />} onClick={() => setDialog('edit')}>Edit draft</Button><Button variant="primary" icon={<Send className="size-4" />} onClick={() => setDialog('submit')}>Submit for review</Button></>}
            {!archived && pending?.status === 'IN_REVIEW' && <Button variant="primary" icon={<ShieldCheck className="size-4" />} onClick={() => setDialog('review')}>Review revision {pending.revision}</Button>}
            {!archived && s.status === 'APPROVED' && <Button icon={<CheckCircle2 className="size-4" />} onClick={() => setDialog('confirm')}>Mark reviewed</Button>}
            {archived ? <Button icon={<RotateCcw className="size-4" />} onClick={() => setDialog('restore')}>Restore</Button> : <Button variant="ghost" icon={<Archive className="size-4" />} onClick={() => setDialog('archive')}>Archive</Button>}
          </span>
        } />
      {pending?.status === 'REJECTED' && pending.reviewNote && <p className="mb-4 flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning"><MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />Changes requested by {pending.reviewedBy?.name}: “{pending.reviewNote}”</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2"><RevisionView rev={shown} isCurrent={shown.id === s.current?.id} /></div>
        <div className="space-y-5">
          <Card title="Document control">
            <dl className="space-y-1.5">
              <DefRow label="Document ID">{s.docNumber}</DefRow>
              <DefRow label="Owner">{s.owner?.name ?? '—'}</DefRow>
              <DefRow label="Department">{s.department?.name ?? 'General'}</DefRow>
              <DefRow label="Revision">{s.current ? s.current.revision : '—'}</DefRow>
              <DefRow label="Approved by">{s.current?.approvedBy ? `${s.current.approvedBy.name}, ${formatDay(s.current.approvedOn!, 'short')}` : '—'}</DefRow>
              <DefRow label="Last updated">{formatDay(s.revisions[0]!.updatedAt.slice(0, 10), 'short')}</DefRow>
              <DefRow label="Review every">{s.reviewIntervalMonths} months</DefRow>
              <DefRow label="Next review"><span className={s.reviewOverdue ? 'font-medium text-critical' : ''}>{s.nextReviewOn ? formatDay(s.nextReviewOn) : '—'}{s.reviewOverdue && ' (overdue)'}</span></DefRow>
              {s.archivedOn && <DefRow label="Archived">{formatDay(s.archivedOn)}</DefRow>}
            </dl>
            {s.checklists.length > 0 && <p className="mt-3 text-xs text-ink-muted">Used by: {s.checklists.map((c) => c.name).join(', ')}</p>}
          </Card>
          <Card title={<span className="inline-flex items-center gap-1">Revision history <LearnTip topic="sopRevisions" /></span>} flush>
            <ul className="divide-y divide-line">
              {s.revisions.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setViewing(r.revision)} className={`block w-full px-4 py-2.5 text-left hover:bg-surface-muted ${shown.id === r.id ? 'bg-accent-soft/40' : ''}`}>
                    <span className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-ink">Revision {r.revision}</span><Badge tone={r.status === 'APPROVED' ? 'good' : r.status === 'IN_REVIEW' ? 'warning' : r.status === 'REJECTED' ? 'critical' : 'neutral'}>{humanize(r.status)}</Badge></span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{r.changeSummary}</span>
                    <span className="mt-0.5 block text-xs text-ink-subtle">{r.author?.name}{r.approvedBy ? ` · approved by ${r.approvedBy.name}` : ''}{r.effectiveOn ? ` · effective ${formatDay(r.effectiveOn, 'short')}` : r.submittedOn ? ` · submitted ${formatDay(r.submittedOn, 'short')}` : ''}</span>
                    <span className="mt-1 block text-xs text-ink-muted">{r.changes.join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      {(dialog === 'revise' || dialog === 'edit') && <SopEditorDialog mode={{ kind: dialog, sop: s }} onClose={() => setDialog(null)} />}
      {dialog && !['revise', 'edit'].includes(dialog) && <ActionDialog kind={dialog as Exclude<DialogKind, 'revise' | 'edit'>} sop={s} onClose={() => setDialog(null)} />}
    </>
  );
}

function RevisionView({ rev, isCurrent }: { rev: SopRevision; isCurrent: boolean }) {
  return (
    <Card title={<span>Revision {rev.revision} {isCurrent ? <Badge tone="good" className="ml-1">In force</Badge> : <Badge className="ml-1">{humanize(rev.status)}</Badge>}</span>}>
      <section>
        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Purpose</h3>
        <p className="mt-1 text-sm text-ink">{rev.purpose}</p>
      </section>
      <section className="mt-4">
        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Scope</h3>
        <p className="mt-1 text-sm text-ink">{rev.scope}</p>
      </section>
      <section className="mt-4">
        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Responsibilities</h3>
        <ul className="mt-1 space-y-1 text-sm">{rev.responsibilities.map((r, i) => <li key={i}><span className="font-medium text-ink">{r.role}:</span> <span className="text-ink-muted">{r.duty}</span></li>)}</ul>
      </section>
      {rev.materials.length > 0 && (
        <section className="mt-4">
          <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Required materials</h3>
          <ul className="mt-1 flex flex-wrap gap-1.5">{rev.materials.map((m) => <li key={m}><Badge>{m}</Badge></li>)}</ul>
        </section>
      )}
      <section className="mt-4">
        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Procedure</h3>
        <ol className="mt-2 space-y-2">
          {rev.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-medium text-accent-strong">{i + 1}</span>
              <span><span className="text-ink">{s.text}</span>{s.note && <span className="mt-0.5 block text-xs text-ink-muted">{s.note}</span>}</span>
            </li>
          ))}
        </ol>
      </section>
    </Card>
  );
}

function ActionDialog({ kind, sop, onClose }: { kind: 'submit' | 'review' | 'confirm' | 'archive' | 'restore'; sop: SopDetail; onClose: () => void }) {
  const [actor, setActor] = useState('');
  const [note, setNote] = useState('');
  const run = useOperationsMutation(async (decision?: 'APPROVE' | 'REQUEST_CHANGES') => {
    switch (kind) {
      case 'submit': return operationsService.submitSop(sop.id, actor);
      case 'review': return operationsService.reviewSop(sop.id, { decision, reviewerId: actor, note: note || null });
      case 'confirm': return operationsService.confirmSopReview(sop.id, actor);
      case 'archive': return operationsService.archiveSop(sop.id, actor, note);
      case 'restore': return operationsService.restoreSop(sop.id, actor);
    }
  });
  const go = async (decision?: 'APPROVE' | 'REQUEST_CHANGES') => { await run.mutateAsync(decision); onClose(); };
  const managers = kind !== 'submit';
  const meta = {
    submit: { title: `Submit revision ${sop.pending?.revision} for review`, body: 'A manager or the owner reviews it. The current revision stays in force until it is approved.' },
    review: { title: `Review revision ${sop.pending?.revision}`, body: `Submitted by ${sop.pending?.author?.name ?? '—'}: “${sop.pending?.changeSummary ?? ''}”. The author can’t approve their own revision.` },
    confirm: { title: 'Mark periodic review done', body: `Confirms ${sop.docNumber} is still correct with no changes and moves the next review out ${sop.reviewIntervalMonths} months.` },
    archive: { title: `Archive ${sop.docNumber}`, body: 'Archived SOPs leave the active library but keep their full revision history.' },
    restore: { title: `Restore ${sop.docNumber}`, body: 'Returns the SOP to the active library.' },
  }[kind];
  return (
    <Dialog open onClose={onClose} title={meta.title} description={meta.body}
      footer={kind === 'review'
        ? <><Button onClick={onClose}>Cancel</Button><Button disabled={!actor || note.trim().length < 3} loading={run.isPending && run.variables === 'REQUEST_CHANGES'} onClick={() => go('REQUEST_CHANGES')}>Request changes</Button><Button variant="primary" disabled={!actor} loading={run.isPending && run.variables === 'APPROVE'} onClick={() => go('APPROVE')}>Approve</Button></>
        : <><Button onClick={onClose}>Cancel</Button><Button variant={kind === 'archive' ? 'danger' : 'primary'} disabled={!actor} loading={run.isPending} onClick={() => go()}>{humanize(kind === 'confirm' ? 'mark_reviewed' : kind)}</Button></>}>
      <PersonSelect id="sop-actor" label={kind === 'review' ? 'Reviewer' : 'Acting as'} value={actor} onChange={setActor} managersOnly={managers} />
      {(kind === 'review' || kind === 'archive') && <Field className="mt-3" label={kind === 'review' ? 'Review note (required to request changes)' : 'Reason'} htmlFor="sop-note"><TextInput id="sop-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
