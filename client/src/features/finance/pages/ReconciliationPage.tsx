import { ArrowLeft, CheckCircle2, EyeOff, Link2, Lock, NotebookPen, Unlink } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBankTransactions, useFinanceMutation, useMatchSuggestions, useReconciliation } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { AccountSelect } from '../components/AccountSelect';
import { EntryLink, MutationError } from '../components/common';
import type { BankTransaction, ReconciliationSummary } from '../types';

export function ReconciliationPage() {
  const { id = '' } = useParams();
  const rec = useReconciliation(id);
  if (rec.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (rec.isError) return <ErrorMessage error={rec.error} onRetry={() => rec.refetch()} />;
  return <Workspace rec={rec.data} />;
}

function Workspace({ rec }: { rec: ReconciliationSummary }) {
  const [filter, setFilter] = useState<'UNMATCHED' | 'MATCHED' | 'all'>(rec.unrecordedBankItems.length ? 'UNMATCHED' : 'all');
  const monthStart = `${rec.statementDate.slice(0, 7)}-01`;
  const txns = useBankTransactions(rec.account.id, { from: monthStart, to: rec.statementDate, status: filter === 'all' ? undefined : filter });
  const complete = useFinanceMutation(() => financeService.completeReconciliation(rec.id));
  const done = rec.status === 'COMPLETED';

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/finance/banking" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Banking</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{rec.account.name} · statement {formatDay(rec.statementDate)}</h1>
        <StatusBadge status={rec.status} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={<span className="inline-flex items-center gap-1">Reconciliation <LearnTip topic="bankReconciliation" /></span>}>
          <dl className="space-y-1.5 text-sm">
            <Line label="Statement ending balance" cents={rec.statementBalanceCents} />
            <Line label="+ Deposits in transit" cents={rec.depositsInTransitCents} muted />
            <Line label="− Outstanding payments" cents={rec.outstandingPaymentsCents} muted />
            <Line label="Adjusted bank balance" cents={rec.adjustedBankBalanceCents} strong />
            <Line label="Book balance (ledger)" cents={rec.bookBalanceCents} strong />
          </dl>
          <div className={cn('mt-3 flex items-center justify-between rounded-md px-3 py-2 text-sm font-semibold', rec.differenceCents === 0 ? 'bg-good-soft text-good' : 'bg-critical-soft text-critical')}>
            <span>Difference</span><Money cents={rec.differenceCents} />
          </div>
          {rec.unrecordedBankItems.length > 0 && (
            <p className="mt-2 text-xs text-ink-muted">{rec.unrecordedBankItems.length} bank item(s) are not in the books yet. Record or match them to clear the difference.</p>
          )}
          <div className="mt-3">
            {done ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-good"><Lock className="size-4" aria-hidden /> Completed {rec.completedAt && formatDay(rec.completedAt)}. Matched lines are locked.</p>
            ) : (
              <Button variant="primary" icon={<CheckCircle2 className="size-4" />} disabled={!rec.canComplete} loading={complete.isPending} onClick={() => complete.mutate(undefined)} className="w-full">
                Complete reconciliation
              </Button>
            )}
            <div className="mt-2"><MutationError error={complete.error} /></div>
          </div>
        </Card>

        <div className="space-y-5 lg:col-span-2">
          <Card flush title="Bank transactions" description={`${rec.clearedCount} cleared through ${formatDay(rec.statementDate)}`}
            action={<Segmented label="Filter" value={filter} onChange={setFilter} options={[{ value: 'UNMATCHED', label: 'Unmatched' }, { value: 'MATCHED', label: 'Matched' }, { value: 'all', label: 'All' }]} />}>
            {txns.isPending ? <Spinner className="p-4" /> : txns.isError ? <div className="p-4"><ErrorMessage error={txns.error} /></div> : (
              <DataTable dense caption="Bank transactions" rows={txns.data} rowKey={(t) => t.id}
                empty={<p className="px-4 py-3 text-sm text-ink-muted">Nothing to show.</p>}
                columns={[
                  { key: 'd', header: 'Date', cell: (t) => <span className="whitespace-nowrap">{formatDay(t.date, 'short')}</span> },
                  { key: 'x', header: 'Bank description', cell: (t) => <span className="text-ink">{t.description}</span> },
                  { key: 'a', header: 'Amount', numeric: true, cell: (t) => <Money cents={t.amountCents} /> },
                  { key: 'm', header: 'Book entry', cell: (t) => (t.match ? <EntryLink id={t.match.entryId} number={t.match.number} /> : <StatusBadge status={t.status} />) },
                  { key: 'act', header: '', cell: (t) => (done ? null : <TxnActions txn={t} />) },
                ]} />
            )}
          </Card>

          <Card flush title="Outstanding book items" description="Recorded in the ledger but not yet cleared by the bank">
            <DataTable dense caption="Outstanding items" rows={[...rec.depositsInTransit, ...rec.outstandingPayments]} rowKey={(l) => l.lineId}
              empty={<p className="px-4 py-3 text-sm text-ink-muted">None. Every book item has cleared.</p>}
              columns={[
                { key: 'd', header: 'Date', cell: (l) => formatDay(l.date, 'short') },
                { key: 'n', header: 'Entry', cell: (l) => <EntryLink id={l.entryId} number={l.number} /> },
                { key: 'm', header: 'Memo', cell: (l) => <span className="text-ink-muted">{l.memo}</span> },
                { key: 'a', header: 'Amount', numeric: true, cell: (l) => <Money cents={l.amountCents} /> },
              ]} />
          </Card>
        </div>
      </div>
    </>
  );
}

function Line({ label, cents, strong, muted }: { label: string; cents: number; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', strong && 'border-t border-line pt-1.5 font-semibold', muted && 'text-ink-muted')}>
      <dt>{label}</dt>
      <dd><Money cents={cents} /></dd>
    </div>
  );
}

function TxnActions({ txn }: { txn: BankTransaction }) {
  const [mode, setMode] = useState<'match' | 'book' | null>(null);
  const unmatch = useFinanceMutation(() => financeService.unmatch(txn.id));
  const ignore = useFinanceMutation((v: boolean) => financeService.ignore(txn.id, v));
  if (txn.status === 'MATCHED') {
    return <Button variant="ghost" className="h-7 px-2 text-xs" icon={<Unlink className="size-3.5" />} loading={unmatch.isPending} onClick={() => unmatch.mutate(undefined)}>Unmatch</Button>;
  }
  if (txn.status === 'IGNORED') {
    return <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => ignore.mutate(false)}>Restore</Button>;
  }
  return (
    <span className="flex justify-end gap-1">
      <Button variant="ghost" className="h-7 px-2 text-xs" icon={<Link2 className="size-3.5" />} onClick={() => setMode('match')}>Match</Button>
      <Button variant="ghost" className="h-7 px-2 text-xs" icon={<NotebookPen className="size-3.5" />} onClick={() => setMode('book')}>Record</Button>
      <Button variant="ghost" className="h-7 px-2 text-xs" icon={<EyeOff className="size-3.5" />} onClick={() => ignore.mutate(true)} aria-label="Ignore" />
      {mode === 'match' && <MatchDialog txn={txn} onClose={() => setMode(null)} />}
      {mode === 'book' && <BookDialog txn={txn} onClose={() => setMode(null)} />}
    </span>
  );
}

function MatchDialog({ txn, onClose }: { txn: BankTransaction; onClose: () => void }) {
  const suggestions = useMatchSuggestions(txn.id);
  const match = useFinanceMutation((lineId: string) => financeService.match(txn.id, lineId));
  return (
    <Dialog open onClose={onClose} title="Match to a book entry" description={<>{txn.description} · <Money cents={txn.amountCents} /> on {formatDay(txn.date)}</>}>
      {suggestions.isPending ? <Spinner /> : suggestions.data?.length ? (
        <ul className="divide-y divide-line">
          {suggestions.data.map((s) => (
            <li key={s.lineId} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0"><span className="tabular font-medium">{s.number}</span> · {formatDay(s.date, 'short')} <span className="block truncate text-xs text-ink-muted">{s.memo}</span></span>
              <Button variant="primary" className="h-7 text-xs" loading={match.isPending} onClick={async () => { await match.mutateAsync(s.lineId); onClose(); }}>Match</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">No unmatched book entries with this exact amount nearby. If the bank recorded something the books don’t have yet (a fee, chargeback or interest), use <strong>Record</strong> instead.</p>
      )}
      <div className="mt-2"><MutationError error={match.error} /></div>
    </Dialog>
  );
}

function BookDialog({ txn, onClose }: { txn: BankTransaction; onClose: () => void }) {
  const [accountId, setAccountId] = useState('');
  const [memo, setMemo] = useState(txn.description);
  const book = useFinanceMutation(() => financeService.bookBankItem(txn.id, accountId, memo));
  const deposit = txn.amountCents > 0;
  return (
    <Dialog open onClose={onClose} title="Record bank item in the books"
      description={<>Posts a journal entry: {deposit ? 'debit' : 'credit'} cash <Money cents={Math.abs(txn.amountCents)} />, {deposit ? 'credit' : 'debit'} the account you choose. It is matched automatically.</>}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!accountId} loading={book.isPending} onClick={async () => { await book.mutateAsync(undefined); onClose(); }}>Post entry</Button></>}>
      <div className="space-y-3">
        <Field label="Offset account" hint={deposit ? 'e.g. interest income, refund' : 'e.g. bank fees, sales (chargeback), supplies'} htmlFor="bk-acct">
          <AccountSelect id="bk-acct" value={accountId} onChange={(e) => setAccountId(e.target.value)} filter={(a) => a.subtype !== 'CASH'} />
        </Field>
        <Field label="Memo" htmlFor="bk-memo"><TextInput id="bk-memo" value={memo} onChange={(e) => setMemo(e.target.value)} /></Field>
      </div>
      <div className="mt-2"><MutationError error={book.error} /></div>
    </Dialog>
  );
}
