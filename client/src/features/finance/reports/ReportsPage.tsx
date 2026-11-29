import { Download, Printer } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { DateRangePicker, rangePresets } from '@/components/ui/DateRangePicker';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { SelectInput } from '@/components/ui/Fields';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useBudgets, useReport } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { cn } from '@/utils/cn';
import { AccountSelect } from '../components/AccountSelect';
import { useBusinessDate } from '../components/common';
import { REPORTS } from './catalog';
import { BalanceSheetView, BudgetVsActualView, CashFlowView, ExpenseReportView, GeneralLedgerView, IncomeStatementView, TrialBalanceView } from './ReportViews';

type ReportKey = (typeof REPORTS)[number]['key'];
const AS_OF_REPORTS: ReportKey[] = ['balance-sheet', 'trial-balance'];

export function ReportsPage() {
  const { report: reportParam } = useParams();
  const report = (REPORTS.find((r) => r.key === reportParam)?.key ?? 'income-statement') as ReportKey;
  const today = useBusinessDate();
  const lastMonth = useMemo(() => rangePresets(today).find((p) => p.key === 'lastMonth')!.range, [today]);
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState(lastMonth);
  const [columns, setColumns] = useState<'total' | 'month'>('total');
  const [compare, setCompare] = useState<'none' | 'prior'>('none');
  const accountId = params.get('accountId') ?? '';
  const budgets = useBudgets();
  const [budgetId, setBudgetId] = useState('');
  useEffect(() => setRange(lastMonth), [lastMonth]);
  useEffect(() => {
    if (!budgetId && budgets.data?.length) setBudgetId((budgets.data.find((b) => b.status === 'ACTIVE') ?? budgets.data[0]!).id);
  }, [budgets.data, budgetId]);

  const query = useMemo(() => {
    switch (report) {
      case 'income-statement': return { from: range.from, to: range.to, columns, compare };
      case 'balance-sheet':
      case 'trial-balance': return { asOf: range.to };
      case 'general-ledger': return { from: range.from, to: range.to, accountId: accountId || undefined };
      case 'budget-vs-actual': return { budgetId, fromMonth: range.from.slice(0, 7), toMonth: range.to.slice(0, 7) };
      default: return { from: range.from, to: range.to };
    }
  }, [report, range, columns, compare, accountId, budgetId]);

  const meta = REPORTS.find((r) => r.key === report)!;
  return (
    <>
      <PageHeader title={meta.label} subtitle={meta.description}
        actions={
          <span className="flex gap-2 print:hidden">
            <ButtonLink download to={financeService.exportUrl(report, query)} icon={<Download className="size-4" />}>Export CSV</ButtonLink>
            <Button icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
          </span>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[13rem_1fr]">
        <nav aria-label="Reports" className="print:hidden">
          <ul className="space-y-0.5">
            {REPORTS.map((r) => (
              <li key={r.key}>
                <Link to={`/finance/reports/${r.key}`} className={cn('block rounded-md px-3 py-1.5 text-sm', r.key === report ? 'bg-accent-soft font-medium text-accent-strong' : 'text-ink-muted hover:bg-surface-muted hover:text-ink')}>
                  {r.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
            <DateRangePicker value={range} onChange={setRange} today={today} single={AS_OF_REPORTS.includes(report)} />
            {report === 'income-statement' && (
              <>
                <Segmented label="Columns" value={columns} onChange={setColumns} options={[{ value: 'total', label: 'Total' }, { value: 'month', label: 'By month' }]} />
                <Segmented label="Compare" value={compare} onChange={setCompare} options={[{ value: 'none', label: 'No comparison' }, { value: 'prior', label: 'vs prior period' }]} />
              </>
            )}
            {report === 'general-ledger' && (
              <AccountSelect aria-label="Account" className="w-72" value={accountId} placeholder="All accounts with activity"
                onChange={(e) => setParams(e.target.value ? { accountId: e.target.value } : {}, { replace: true })} />
            )}
            {report === 'budget-vs-actual' && (
              <SelectInput aria-label="Budget" className="w-64" value={budgetId} onChange={(e) => setBudgetId(e.target.value)}>
                {budgets.data?.map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === 'ACTIVE' ? ' (active)' : ''}</option>)}
              </SelectInput>
            )}
          </div>
          <ReportBody key={report} report={report} query={query} enabled={report !== 'budget-vs-actual' || Boolean(budgetId)} />
        </div>
      </div>
    </>
  );
}

type Q = Record<string, string | number | undefined>;

function ReportBody({ report, query, enabled }: { report: ReportKey; query: Q; enabled: boolean }) {
  switch (report) {
    case 'income-statement': return <Load q={useReport('is', query, financeService.incomeStatement, enabled)}>{(d) => <IncomeStatementView data={d} />}</Load>;
    case 'balance-sheet': return <Load q={useReport('bs', query, (q) => financeService.balanceSheet(String(q.asOf)), enabled)}>{(d) => <BalanceSheetView data={d} />}</Load>;
    case 'cash-flow': return <Load q={useReport('cf', query, financeService.cashFlow, enabled)}>{(d) => <CashFlowView data={d} />}</Load>;
    case 'trial-balance': return <Load q={useReport('tb', query, (q) => financeService.trialBalance(String(q.asOf)), enabled)}>{(d) => <TrialBalanceView data={d} />}</Load>;
    case 'general-ledger': return <Load q={useReport('gl', query, financeService.generalLedger, enabled)}>{(d) => <GeneralLedgerView data={d} />}</Load>;
    case 'expenses': return <Load q={useReport('exp', query, financeService.expenseReport, enabled)}>{(d) => <ExpenseReportView data={d} />}</Load>;
    case 'budget-vs-actual': return <Load q={useReport('bva', query, financeService.budgetVsActual, enabled)}>{(d) => <BudgetVsActualView data={d} />}</Load>;
  }
}

function Load<T>({ q, children }: { q: { data: T | undefined; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || q.data === undefined) return <Skeleton className="h-96 w-full" />;
  return <>{children(q.data)}</>;
}
