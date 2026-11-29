import { ArrowLeft, CalendarCheck, ClipboardCheck, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useDepreciation, useFinanceMutation, usePeriod, usePeriods } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay } from '@/utils/format';
import { MutationError, useBusinessDate } from '../components/common';

export function PeriodsPage() {
  const periods = usePeriods();
  return (
    <>
      <PageHeader title="Accounting periods" subtitle="Monthly close: the bookkeeper closes a month (locking it), the owner reviews and signs off" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" flush>
          <QueryState query={periods} loading={<Spinner className="p-4" />}>
            {(rows) => (
              <DataTable caption="Accounting periods" rows={rows} rowKey={(r) => r.id} columns={[
                { key: 'm', header: 'Period', cell: (r) => <Link to={`/finance/periods/${r.month}`} className="font-medium text-accent-strong hover:underline">{r.label}</Link> },
                { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
                { key: 'e', header: 'Entries', numeric: true, cell: (r) => <span>{r.postedEntries}{r.draftEntries ? <span className="ml-1 text-warning">+{r.draftEntries} draft</span> : null}</span> },
                { key: 'c', header: 'Closed', cell: (r) => (r.closedOn ? formatDay(r.closedOn) : '—') },
                { key: 'r', header: 'Reviewed', cell: (r) => (r.reviewedOn ? formatDay(r.reviewedOn) : '—') },
              ]} />
            )}
          </QueryState>
        </Card>
        <DepreciationCard />
      </div>
    </>
  );
}

function DepreciationCard() {
  const month = useBusinessDate().slice(0, 7);
  const schedule = useDepreciation(month);
  const run = useFinanceMutation(() => financeService.runDepreciation(month));
  return (
    <Card title={<span className="inline-flex items-center gap-1">Depreciation <LearnTip topic="depreciation" /></span>} description="Straight-line, monthly">
      {schedule.isPending ? <Skeleton className="h-24 w-full" /> : schedule.data && (
        <>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Fixed assets at cost</dt><dd><Money cents={schedule.data.totals.costCents} /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Accumulated through {month}</dt><dd><Money cents={schedule.data.totals.accumulatedCents} /></dd></div>
            <div className="flex justify-between font-semibold"><dt>Net book value</dt><dd><Money cents={schedule.data.totals.bookValueCents} /></dd></div>
            <div className="flex justify-between border-t border-line pt-1.5"><dt className="text-ink-muted">Monthly charge</dt><dd><Money cents={schedule.data.totals.monthlyCents} /></dd></div>
          </dl>
          <Button className="mt-3 w-full" loading={run.isPending} onClick={() => run.mutate(undefined)}>Post {month} depreciation</Button>
          {run.isSuccess && <p className="mt-2 text-xs text-good">Posted {run.data.number}.</p>}
          <div className="mt-2"><MutationError error={run.error} /></div>
        </>
      )}
    </Card>
  );
}

export function PeriodPage() {
  const { id = '' } = useParams();
  const period = usePeriod(id);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');
  const close = useFinanceMutation(() => financeService.closePeriod(id));
  const review = useFinanceMutation(() => financeService.reviewPeriod(id));
  const reopen = useFinanceMutation(() => financeService.reopenPeriod(id, reason));

  if (period.isPending) return <Card><Skeleton className="h-48 w-full" /></Card>;
  if (period.isError) return <ErrorMessage error={period.error} onRetry={() => period.refetch()} />;
  const p = period.data;
  const range = { from: `${p.month}-01`, to: endOfMonth(p.month) };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/finance/periods" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Periods</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{p.label}</h1>
        <StatusBadge status={p.status} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Close checklist" description={p.notes ?? undefined}>
          <ol className="space-y-3 text-sm">
            <Step done={p.draftEntries === 0} icon={ClipboardCheck} title="No draft entries" detail={p.draftEntries ? `${p.draftEntries} draft entr${p.draftEntries === 1 ? 'y' : 'ies'} must be posted or deleted` : `${p.postedEntries} posted entries`} />
            <Step done={p.status !== 'OPEN'} icon={Lock} title="Bookkeeper close" detail={p.closedOn ? `Closed ${formatDay(p.closedOn)}. Posting is locked` : 'Open for posting'} />
            <Step done={p.status === 'REVIEWED'} icon={ShieldCheck} title="Owner review" detail={p.reviewedOn ? `Signed off ${formatDay(p.reviewedOn)}` : 'Review the statements below, then sign off'} />
          </ol>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <ButtonLink to={`/finance/reports/income-statement`} icon={<CalendarCheck className="size-4" />}>Income statement</ButtonLink>
            <ButtonLink to={`/finance/reports/balance-sheet`}>Balance sheet</ButtonLink>
            <ButtonLink to={`/finance/reports/cash-flow`}>Cash flow</ButtonLink>
            <ButtonLink to={`/?month=${p.month}`}>Dashboard for {p.label.split(' ')[0]}</ButtonLink>
          </div>
          <p className="mt-2 text-xs text-ink-subtle">Statements default to the last closed month ({formatDay(range.from, 'short')} – {formatDay(range.to, 'short')}); adjust dates on the report.</p>
        </Card>
        <Card title="Actions">
          <div className="flex flex-col gap-2">
            {p.status === 'OPEN' && <Button variant="primary" icon={<Lock className="size-4" />} loading={close.isPending} onClick={() => close.mutate(undefined)}>Close period</Button>}
            {p.status === 'CLOSED' && <Button variant="primary" icon={<ShieldCheck className="size-4" />} loading={review.isPending} onClick={() => review.mutate(undefined)}>Sign off as reviewed</Button>}
            {p.status !== 'OPEN' && <Button icon={<RotateCcw className="size-4" />} onClick={() => setReopening(true)}>Reopen period</Button>}
          </div>
          <div className="mt-2"><MutationError error={close.error ?? review.error} /></div>
        </Card>
      </div>
      <Dialog open={reopening} onClose={() => setReopening(false)} title={`Reopen ${p.label}`} description="Reopening allows posting again. The reason is kept in the audit log."
        footer={<><Button onClick={() => setReopening(false)}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 5} loading={reopen.isPending} onClick={async () => { await reopen.mutateAsync(undefined); setReopening(false); }}>Reopen</Button></>}>
        <Field label="Reason" htmlFor="reopen-reason"><TextInput id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Late vendor credit memo" /></Field>
        <div className="mt-2"><MutationError error={reopen.error} /></div>
      </Dialog>
    </>
  );
}

function Step({ done, icon: Icon, title, detail }: { done: boolean; icon: typeof Lock; title: string; detail: string }) {
  return (
    <li className="flex gap-3">
      <span className={`grid size-7 shrink-0 place-items-center rounded-full ${done ? 'bg-good-soft text-good' : 'bg-surface-muted text-ink-subtle'}`}><Icon className="size-3.5" aria-hidden /></span>
      <div><p className="font-medium text-ink">{title}{done && <span className="sr-only"> (done)</span>}</p><p className="text-xs text-ink-muted">{detail}</p></div>
    </li>
  );
}

function endOfMonth(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10);
}
