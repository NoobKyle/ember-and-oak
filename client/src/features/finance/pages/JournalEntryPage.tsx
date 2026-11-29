import { zodResolver } from '@hookform/resolvers/zod';
import { journalEntrySchema, type JournalEntryInput } from '@ember/shared';
import type { z } from 'zod';
import { ArrowLeft, Lock, Plus, RotateCcw, Trash2, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, MoneyInput, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useFinanceMutation, useJournalEntry } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay, humanize } from '@/utils/format';
import { AccountSelect } from '../components/AccountSelect';
import { BalanceBar, EntryLink, MutationError, useBusinessDate } from '../components/common';
import type { JournalEntryDetail } from '../types';

/** /finance/journal/new and /finance/journal/:id. Drafts are editable; posted entries are read-only. */
export function JournalEntryPage() {
  const { id } = useParams();
  const entry = useJournalEntry(id);

  if (!id) return <EntryEditor />;
  if (entry.isPending) return <Card><Skeleton className="h-40 w-full" /></Card>;
  if (entry.isError) return <ErrorMessage error={entry.error} onRetry={() => entry.refetch()} />;
  return entry.data.status === 'DRAFT' ? <EntryEditor existing={entry.data} /> : <PostedEntry entry={entry.data} />;
}

const blankLine = () => ({ accountId: '', debitCents: 0, creditCents: 0, memo: '' });

function EntryEditor({ existing }: { existing?: JournalEntryDetail }) {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const form = useForm<z.input<typeof journalEntrySchema>, unknown, JournalEntryInput>({
    resolver: zodResolver(journalEntrySchema),
    defaultValues: existing
      ? { date: existing.date, memo: existing.memo, reference: existing.reference ?? '', lines: existing.lines.map((l) => ({ accountId: l.accountId, debitCents: l.debitCents, creditCents: l.creditCents, memo: l.memo ?? '' })) }
      : { date: today, memo: '', reference: '', lines: [blankLine(), blankLine()] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'lines' });
  const lines = useWatch({ control: form.control, name: 'lines' }) ?? [];
  const debits = lines.reduce((s, l) => s + (l?.debitCents ?? 0), 0);
  const credits = lines.reduce((s, l) => s + (l?.creditCents ?? 0), 0);

  const save = useFinanceMutation((input: JournalEntryInput) => (existing ? financeService.updateEntry(existing.id, input) : financeService.createEntry(input)));
  const post = useFinanceMutation((entryId: string) => financeService.postEntry(entryId));
  const del = useFinanceMutation((entryId: string) => financeService.deleteEntry(entryId));

  const submit = (andPost: boolean) =>
    form.handleSubmit(async (input) => {
      const saved = await save.mutateAsync(input);
      if (andPost) await post.mutateAsync(saved.id);
      navigate(`/finance/journal/${saved.id}`, { replace: true });
    });

  const errors = form.formState.errors;
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <EntryHeader title={existing ? `Draft ${existing.number}` : 'New journal entry'} status={existing ? 'DRAFT' : undefined} />
      <Card>
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr_12rem]">
          <Field label="Date" error={errors.date?.message} htmlFor="je-date">
            <TextInput id="je-date" type="date" {...form.register('date')} invalid={Boolean(errors.date)} />
          </Field>
          <Field label="Description" error={errors.memo?.message} htmlFor="je-memo">
            <TextInput id="je-memo" placeholder="What happened and why" {...form.register('memo')} invalid={Boolean(errors.memo)} />
          </Field>
          <Field label="Reference" htmlFor="je-ref">
            <TextInput id="je-ref" placeholder="Invoice #, check #…" {...form.register('reference')} />
          </Field>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="py-1.5 pr-2 font-medium">Account</th>
                <th className="py-1.5 pr-2 font-medium">Line memo</th>
                <th className="w-36 py-1.5 pr-2 text-right font-medium">Debit <LearnTip topic="debitsCredits" /></th>
                <th className="w-36 py-1.5 pr-2 text-right font-medium">Credit</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {fields.map((f, i) => (
                <tr key={f.id} className="border-b border-line last:border-0">
                  <td className="py-1.5 pr-2">
                    <AccountSelect aria-label={`Line ${i + 1} account`} {...form.register(`lines.${i}.accountId`)} invalid={Boolean(errors.lines?.[i]?.accountId)} />
                  </td>
                  <td className="py-1.5 pr-2"><TextInput aria-label={`Line ${i + 1} memo`} {...form.register(`lines.${i}.memo`)} /></td>
                  <td className="py-1.5 pr-2">
                    <Controller control={form.control} name={`lines.${i}.debitCents`} render={({ field }) => (
                      <MoneyInput aria-label={`Line ${i + 1} debit`} value={field.value ?? 0} onChange={(v) => { field.onChange(v); if (v > 0) form.setValue(`lines.${i}.creditCents`, 0); }} />
                    )} />
                  </td>
                  <td className="py-1.5 pr-2">
                    <Controller control={form.control} name={`lines.${i}.creditCents`} render={({ field }) => (
                      <MoneyInput aria-label={`Line ${i + 1} credit`} value={field.value ?? 0} onChange={(v) => { field.onChange(v); if (v > 0) form.setValue(`lines.${i}.debitCents`, 0); }} />
                    )} />
                  </td>
                  <td className="py-1.5 text-right">
                    <button type="button" onClick={() => remove(i)} disabled={fields.length <= 2} className="rounded p-1 text-ink-subtle hover:text-critical disabled:opacity-30" aria-label={`Remove line ${i + 1}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => append(blankLine())}>Add line</Button>
          <BalanceBar debits={debits} credits={credits} />
        </div>
        {errors.lines?.message && <p className="mt-2 text-xs text-critical">{errors.lines.message}</p>}
        <div className="mt-3 space-y-2">
          <MutationError error={save.error ?? post.error ?? del.error} />
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-line pt-3">
          {existing && (
            <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending}
              onClick={async () => { await del.mutateAsync(existing.id); navigate('/finance/journal'); }}>
              Delete draft
            </Button>
          )}
          <Button onClick={submit(false)} loading={save.isPending && !post.isPending}>Save draft</Button>
          <Button variant="primary" icon={<Lock className="size-4" />} onClick={submit(true)} loading={post.isPending} disabled={debits !== credits || debits === 0}>
            Save &amp; post
          </Button>
        </div>
      </Card>
    </form>
  );
}

function PostedEntry({ entry }: { entry: JournalEntryDetail }) {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const [dialog, setDialog] = useState<'reverse' | 'correct' | null>(null);
  const [date, setDate] = useState(today);
  const [memo, setMemo] = useState('');
  useEffect(() => setDate(today), [today]);
  const reverse = useFinanceMutation(() => financeService.reverseEntry(entry.id, { date, memo: memo || undefined }));
  const correct = useFinanceMutation(() => financeService.correctEntry(entry.id, { date }));
  const canReverse = !entry.reversedBy && !entry.reversalOf && !entry.sourceDocument;

  return (
    <>
      <EntryHeader title={entry.number} status="POSTED" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={entry.memo} description={`${formatDay(entry.date)} · ${humanize(entry.source)}${entry.reference ? ` · ${entry.reference}` : ''}`} flush>
          <DataTable
            caption="Entry lines"
            rows={entry.lines}
            rowKey={(l) => l.id}
            columns={[
              { key: 'a', header: 'Account', cell: (l) => <span><span className="tabular text-ink-muted">{l.accountCode}</span> {l.accountName}</span> },
              { key: 'm', header: 'Memo', cell: (l) => <span className="text-ink-muted">{l.memo ?? l.vendor?.name ?? l.employee?.name ?? ''}</span> },
              { key: 'd', header: 'Debit', numeric: true, cell: (l) => (l.debitCents ? <Money cents={l.debitCents} /> : '') },
              { key: 'c', header: 'Credit', numeric: true, cell: (l) => (l.creditCents ? <Money cents={l.creditCents} /> : '') },
            ]}
          />
          <div className="p-3"><BalanceBar debits={entry.totals.debits} credits={entry.totals.credits} /></div>
        </Card>

        <div className="space-y-4">
          <Card title="Record">
            <dl className="space-y-2 text-sm">
              <Row label="Posted">{entry.postedAt ? new Date(entry.postedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : 'At import'}</Row>
              <Row label="Posted by">{entry.postedBy}</Row>
              {entry.sourceDocument && <Row label="Source"><Link to={entry.sourceDocument.href} className="text-accent-strong hover:underline">{entry.sourceDocument.label}</Link></Row>}
              {entry.reversalOf && <Row label="Reverses"><EntryLink {...entry.reversalOf} /></Row>}
              {entry.reversedBy && <Row label="Reversed by"><EntryLink {...entry.reversedBy} /></Row>}
            </dl>
          </Card>
          <Card title={<span className="inline-flex items-center gap-1">Make a change <LearnTip topic="doubleEntryIntegrity" /></span>}>
            {canReverse ? (
              <div className="flex flex-wrap gap-2">
                <Button icon={<RotateCcw className="size-4" />} onClick={() => setDialog('reverse')}>Reverse</Button>
                <Button icon={<Wrench className="size-4" />} onClick={() => setDialog('correct')}>Correct</Button>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">
                {entry.sourceDocument ? <>This entry was created by <Link to={entry.sourceDocument.href} className="text-accent-strong hover:underline">{entry.sourceDocument.label}</Link>. Change it there (e.g. void the bill).</>
                  : entry.reversedBy ? 'This entry has already been reversed.'
                  : entry.reversalOf ? 'Reversals cannot be reversed again.'
                  : 'Generated by an automated process; corrections are made on the source record.'}
              </p>
            )}
          </Card>
        </div>
      </div>

      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog === 'reverse' ? `Reverse ${entry.number}` : `Correct ${entry.number}`}
        description={dialog === 'reverse' ? 'Posts an equal and opposite entry. The original stays on record.' : 'Posts a reversal, then opens an editable draft copy for the corrected amounts.'}
        footer={
          <>
            <Button onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant="primary" loading={reverse.isPending || correct.isPending} onClick={async () => {
              if (dialog === 'reverse') {
                const r = await reverse.mutateAsync(undefined);
                setDialog(null);
                navigate(`/finance/journal/${r.id}`);
              } else {
                const r = await correct.mutateAsync(undefined);
                setDialog(null);
                navigate(`/finance/journal/${r.draftId}`);
              }
            }}>
              {dialog === 'reverse' ? 'Post reversal' : 'Reverse and edit copy'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Reversal date" hint="Must fall in an open accounting period" htmlFor="rev-date">
            <TextInput id="rev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {dialog === 'reverse' && (
            <Field label="Memo (optional)" htmlFor="rev-memo">
              <TextInput id="rev-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder={`Reversal of ${entry.number}`} />
            </Field>
          )}
          <MutationError error={reverse.error ?? correct.error} />
        </div>
      </Dialog>
    </>
  );
}

function EntryHeader({ title, status }: { title: string; status?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Link to="/finance/journal" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Journal
      </Link>
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      {status && <StatusBadge status={status} />}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}
