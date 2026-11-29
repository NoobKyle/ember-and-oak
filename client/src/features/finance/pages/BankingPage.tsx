import { Landmark, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, MoneyInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBankAccounts, useFinanceMutation, useReconciliations } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay } from '@/utils/format';
import { MutationError, useBusinessDate } from '../components/common';
import type { BankAccount } from '../types';

const SAMPLE = `date,description,amount,reference
2026-11-26,BRIGHTPAY SETTLEMENT + CASH DEPOSIT,1712.40,
2026-11-27,MONTHLY SERVICE CHARGE,-18.00,`;

export function BankingPage() {
  const accounts = useBankAccounts();
  const recs = useReconciliations();
  const [importing, setImporting] = useState<BankAccount | null>(null);
  const [starting, setStarting] = useState<BankAccount | null>(null);

  return (
    <>
      <PageHeader title="Banking" subtitle="Bank statements, matching and reconciliation" />
      <div className="mb-4"><LearnPanel topic="bankReconciliation" /></div>
      <QueryState query={accounts} loading={<Spinner />}>
        {(rows) => (
          <div className="grid gap-4 md:grid-cols-2">
            {rows.map((a) => (
              <Card key={a.id} title={<span className="inline-flex items-center gap-2"><Landmark className="size-4 text-ink-subtle" aria-hidden />{a.name}</span>} description={`GL ${a.code}`}>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-ink-muted">Book balance</dt><dd className="mt-0.5 font-semibold"><Money cents={a.bookBalanceCents} /></dd></div>
                  <div><dt className="text-xs text-ink-muted">Last reconciled</dt><dd className="mt-0.5">{a.lastReconciled ? formatDay(a.lastReconciled.statementDate) : 'Never'}</dd></div>
                  <div><dt className="text-xs text-ink-muted">Unmatched</dt><dd className="mt-0.5">{a.unmatchedCount ? <Badge tone="warning">{a.unmatchedCount}</Badge> : '0'}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  {a.inProgress ? (
                    <Link to={`/finance/banking/reconciliations/${a.inProgress.id}`} className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-sm font-medium text-white hover:bg-accent-strong">
                      Continue reconciliation · {formatDay(a.inProgress.statementDate, 'short')}
                    </Link>
                  ) : (
                    <Button variant="primary" onClick={() => setStarting(a)}>Start reconciliation</Button>
                  )}
                  <Button icon={<Upload className="size-4" />} onClick={() => setImporting(a)}>Import statement</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryState>

      <Card className="mt-5" flush title="Reconciliation history">
        <QueryState query={recs} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Landmark} compact title="No reconciliations yet" />}>
          {(rows) => (
            <DataTable caption="Reconciliations" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'd', header: 'Statement date', cell: (r) => <Link to={`/finance/banking/reconciliations/${r.id}`} className="font-medium text-accent-strong hover:underline">{formatDay(r.statementDate)}</Link> },
              { key: 'a', header: 'Account', cell: (r) => r.account.name },
              { key: 'b', header: 'Statement balance', numeric: true, cell: (r) => <Money cents={r.statementBalanceCents} /> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { key: 'c', header: 'Completed', cell: (r) => (r.completedAt ? formatDay(r.completedAt) : '—') },
            ]} />
          )}
        </QueryState>
      </Card>

      {importing && <ImportDialog account={importing} onClose={() => setImporting(null)} />}
      {starting && <StartDialog account={starting} onClose={() => setStarting(null)} />}
    </>
  );
}

function ImportDialog({ account, onClose }: { account: BankAccount; onClose: () => void }) {
  const [csv, setCsv] = useState('');
  const run = useFinanceMutation(() => financeService.importStatement(account.id, csv));
  return (
    <Dialog open onClose={onClose} size="lg" title={`Import statement · ${account.name}`}
      description="CSV columns: date (YYYY-MM-DD or MM/DD/YYYY), description, amount (deposits positive, withdrawals negative), optional reference."
      footer={<><Button onClick={onClose}>{run.data ? 'Done' : 'Cancel'}</Button>{!run.data && <Button variant="primary" disabled={!csv.trim()} loading={run.isPending} onClick={() => run.mutate(undefined)}>Import &amp; auto-match</Button>}</>}
    >
      {run.data ? (
        <p className="text-sm text-ink">
          Imported {run.data.created} transaction{run.data.created === 1 ? '' : 's'} · {run.data.autoMatched} matched automatically · {run.data.duplicates} duplicate{run.data.duplicates === 1 ? '' : 's'} skipped.
        </p>
      ) : (
        <>
          <input type="file" accept=".csv,text/csv" aria-label="Statement file" className="mb-2 block text-sm"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
          <TextArea aria-label="Statement CSV" rows={8} className="font-mono text-xs" placeholder={SAMPLE} value={csv} onChange={(e) => setCsv(e.target.value)} />
          <button type="button" onClick={() => setCsv(SAMPLE)} className="mt-1 text-xs text-accent-strong hover:underline">Use sample rows</button>
        </>
      )}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function StartDialog({ account, onClose }: { account: BankAccount; onClose: () => void }) {
  const navigate = useNavigate();
  const [date, setDate] = useState(useBusinessDate());
  const [balance, setBalance] = useState(0);
  const start = useFinanceMutation(() => financeService.startReconciliation({ cashAccountId: account.id, statementDate: date, statementBalanceCents: balance }));
  return (
    <Dialog open onClose={onClose} title={`Reconcile ${account.name}`} description="Enter the ending balance printed on the bank statement."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={start.isPending} onClick={async () => { const r = await start.mutateAsync(undefined); navigate(`/finance/banking/reconciliations/${r.id}`); }}>Start</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Statement date" htmlFor="rec-date"><TextInput id="rec-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Statement ending balance" htmlFor="rec-bal"><MoneyInput id="rec-bal" value={balance} onChange={setBalance} /></Field>
      </div>
      <div className="mt-2"><MutationError error={start.error} /></div>
    </Dialog>
  );
}
