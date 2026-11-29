import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { MoneyInput, SelectInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBudget, useFinanceMutation, useReport } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { MutationError } from '../components/common';
import { BudgetVsActualView } from '../reports/ReportViews';
import type { BudgetGrid } from '../types';

export function BudgetPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const budget = useBudget(id);
  const view = params.get('month') || params.get('view') === 'variance' ? 'variance' : 'plan';

  if (budget.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (budget.isError) return <ErrorMessage error={budget.error} onRetry={() => budget.refetch()} />;
  const b = budget.data;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/finance/budgets" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Budgets</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{b.name}</h1>
        <StatusBadge status={b.status} />
        <span className="ml-auto">
          <Segmented label="View" value={view} onChange={(v) => setParams(v === 'variance' ? { view: 'variance' } : {}, { replace: true })}
            options={[{ value: 'plan', label: 'Plan' }, { value: 'variance', label: 'Budget vs. actual' }]} />
        </span>
      </div>
      {b.notes && <p className="mb-4 text-sm text-ink-muted">{b.notes}</p>}
      {view === 'plan' ? <PlanGrid budget={b} /> : <Variance budget={b} initialMonth={params.get('month') ?? undefined} />}
    </>
  );
}

function PlanGrid({ budget }: { budget: BudgetGrid }) {
  const [edits, setEdits] = useState<Record<string, number>>({});
  const save = useFinanceMutation(() =>
    financeService.updateBudgetLines(budget.id, Object.entries(edits).map(([key, amountCents]) => {
      const [accountId, month] = key.split('|') as [string, string];
      return { accountId, month, amountCents };
    })),
  );
  const activate = useFinanceMutation(() => financeService.setBudgetStatus(budget.id, 'ACTIVE'));
  const value = (accountId: string, month: string, i: number, row: BudgetGrid['rows'][number]) => edits[`${accountId}|${month}`] ?? row.months[i]!;
  const dirty = Object.keys(edits).length;
  const readOnly = budget.status === 'ARCHIVED';

  const sections = [
    { type: 'REVENUE', label: 'Revenue targets' },
    { type: 'EXPENSE', label: 'Expense limits' },
  ] as const;
  const totals = useMemo(() => {
    const sum = (type: string) => budget.months.map((m, i) => budget.rows.filter((r) => r.type === type).reduce((s, r) => s + value(r.accountId, m.month, i, r), 0));
    const revenue = sum('REVENUE');
    const expenses = sum('EXPENSE');
    return { revenue, expenses, net: revenue.map((v, i) => v - expenses[i]!) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budget, edits]);

  return (
    <Card flush
      title="Monthly plan"
      description={readOnly ? 'Archived budgets are read-only.' : 'Edit any cell, then save. Zero removes the line.'}
      action={
        <span className="flex gap-2">
          {budget.status !== 'ACTIVE' && !readOnly && <Button icon={<CheckCircle2 className="size-4" />} loading={activate.isPending} onClick={() => activate.mutate(undefined)}>Make active</Button>}
          {!readOnly && <Button variant="primary" icon={<Save className="size-4" />} disabled={!dirty} loading={save.isPending} onClick={async () => { await save.mutateAsync(undefined); setEdits({}); }}>Save{dirty ? ` (${dirty})` : ''}</Button>}
        </span>
      }
    >
      <div className="px-4 pt-2"><MutationError error={save.error ?? activate.error} /></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] text-xs">
          <thead>
            <tr className="border-b border-line bg-surface-muted text-ink-muted">
              <th className="sticky left-0 z-10 bg-surface-muted px-3 py-2 text-left font-medium">Account</th>
              {budget.months.map((m) => <th key={m.month} className="px-1 py-2 text-right font-medium">{m.label}</th>)}
              <th className="px-3 py-2 text-right font-medium">Year</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <Section key={s.type} label={s.label} rows={budget.rows.filter((r) => r.type === s.type)} budget={budget} edits={edits} setEdits={setEdits} value={value} readOnly={readOnly}
                totals={s.type === 'REVENUE' ? totals.revenue : totals.expenses} />
            ))}
            <tr className="border-y-2 border-ink/70 font-semibold">
              <td className="sticky left-0 bg-surface px-3 py-2">Planned net income</td>
              {totals.net.map((v, i) => <td key={i} className="px-1 py-2 text-right"><Money cents={v} decimals={false} /></td>)}
              <td className="px-3 py-2 text-right"><Money cents={totals.net.reduce((s, v) => s + v, 0)} decimals={false} /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Section({ label, rows, budget, setEdits, value, readOnly, totals }: {
  label: string; rows: BudgetGrid['rows']; budget: BudgetGrid; edits: Record<string, number>;
  setEdits: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  value: (accountId: string, month: string, i: number, row: BudgetGrid['rows'][number]) => number; readOnly: boolean; totals: number[];
}) {
  return (
    <>
      <tr><th colSpan={14} className="px-3 pb-1 pt-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">{label}</th></tr>
      {rows.map((r) => (
        <tr key={r.accountId} className="border-b border-line">
          <td className="sticky left-0 z-10 max-w-52 truncate bg-surface px-3 py-1 text-ink" title={`${r.code} ${r.name}`}><span className="tabular mr-1.5 text-ink-subtle">{r.code}</span>{r.name}</td>
          {budget.months.map((m, i) => (
            <td key={m.month} className="px-0.5 py-0.5">
              {readOnly ? <Money cents={r.months[i]!} decimals={false} className="block text-right" /> : (
                <MoneyInput aria-label={`${r.name} ${m.label}`} value={value(r.accountId, m.month, i, r)} className="w-[5.5rem]"
                  onChange={(cents) => setEdits((e) => ({ ...e, [`${r.accountId}|${m.month}`]: cents }))} />
              )}
            </td>
          ))}
          <td className="px-3 py-1 text-right"><Money cents={budget.months.reduce((s, m, i) => s + value(r.accountId, m.month, i, r), 0)} decimals={false} /></td>
        </tr>
      ))}
      <tr className="border-b border-line-strong font-medium">
        <td className="sticky left-0 bg-surface px-3 py-1.5">Total</td>
        {totals.map((v, i) => <td key={i} className="px-1 py-1.5 text-right"><Money cents={v} decimals={false} /></td>)}
        <td className="px-3 py-1.5 text-right"><Money cents={totals.reduce((s, v) => s + v, 0)} decimals={false} /></td>
      </tr>
    </>
  );
}

function Variance({ budget, initialMonth }: { budget: BudgetGrid; initialMonth?: string }) {
  const first = budget.months[0]!.month;
  const [from, setFrom] = useState(initialMonth ?? first);
  const [to, setTo] = useState(initialMonth ?? budget.months.at(-1)!.month);
  const report = useReport('bva', { budgetId: budget.id, fromMonth: from, toMonth: to }, financeService.budgetVsActual);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SelectInput aria-label="From month" className="w-36" value={from} onChange={(e) => setFrom(e.target.value)}>
          {budget.months.map((m) => <option key={m.month} value={m.month}>{m.label} {m.month.slice(0, 4)}</option>)}
        </SelectInput>
        <span className="text-xs text-ink-subtle">to</span>
        <SelectInput aria-label="To month" className="w-36" value={to} onChange={(e) => setTo(e.target.value)}>
          {budget.months.filter((m) => m.month >= from).map((m) => <option key={m.month} value={m.month}>{m.label} {m.month.slice(0, 4)}</option>)}
        </SelectInput>
      </div>
      {report.isError ? <ErrorMessage error={report.error} /> : report.data ? <BudgetVsActualView data={report.data} /> : <Skeleton className="h-96 w-full" />}
    </>
  );
}
