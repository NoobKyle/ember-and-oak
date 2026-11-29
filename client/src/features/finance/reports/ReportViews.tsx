import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Card } from '@/components/ui/Card';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { cn } from '@/utils/cn';
import { formatDay, formatMoney, formatPercent } from '@/utils/format';
import type { BalanceSheet, BudgetVsActual, CashFlowStatement, ExpenseReport, GeneralLedger, IncomeStatement, TrialBalance, VarianceRow } from '../types';
import { StatementTable, type StatementLine } from './StatementTable';

export function IncomeStatementView({ data }: { data: IncomeStatement }) {
  const lines: StatementLine[] = [];
  for (const s of data.sections) {
    if (s.rows.length === 0 && s.key !== 'revenue') continue;
    lines.push({ key: `${s.key}-h`, label: s.label, amounts: [], kind: 'heading' });
    for (const r of s.rows) lines.push({ key: r.code, label: <><span className="tabular mr-2 text-ink-subtle">{r.code}</span>{r.name}</>, amounts: r.amounts, indent: true });
    lines.push({ key: `${s.key}-t`, label: `Total ${s.label.toLowerCase()}`, amounts: s.totals, kind: 'subtotal' });
    if (s.key === 'cogs') lines.push({ key: 'gp', label: 'Gross profit', amounts: data.grossProfit, kind: 'total' });
    if (s.key === 'operating') lines.push({ key: 'oi', label: 'Operating income', amounts: data.operatingIncome, kind: 'total' });
  }
  lines.push({ key: 'ni', label: 'Net income', amounts: data.netIncome, kind: 'grand' });
  const revenue = data.sections.find((s) => s.key === 'revenue')?.totals[0] ?? 0;

  return (
    <>
      <div className="mb-3"><LearnPanel topic="revenueExpenses">
        Net income of {formatMoney(data.netIncome[0]!)} on {formatMoney(revenue)} of revenue is a {revenue ? formatPercent(data.netIncome[0]! / revenue) : '—'} net margin for this period.
      </LearnPanel></div>
      <Card flush><StatementTable caption="Income statement" columns={data.columns.map((c) => c.label)} lines={lines} /></Card>
    </>
  );
}

export function BalanceSheetView({ data }: { data: BalanceSheet }) {
  const row = (prefix: string) => (l: BalanceSheet['equity']['lines'][number], i: number): StatementLine => ({
    key: `${prefix}-${l.code}-${i}`, label: <>{l.code && <span className="tabular mr-2 text-ink-subtle">{l.code}</span>}{l.name}</>, amounts: [l.amountCents], indent: true,
  });
  const lines: StatementLine[] = [
    { key: 'a', label: 'Assets', amounts: [], kind: 'heading' },
    ...data.assets.current.map(row('ca')),
    { key: 'ca-t', label: 'Total current assets', amounts: [data.assets.totalCurrent], kind: 'subtotal' },
    ...data.assets.longTerm.map(row('la')),
    { key: 'a-t', label: 'Total assets', amounts: [data.assets.total], kind: 'grand' },
    { key: 'l', label: 'Liabilities', amounts: [], kind: 'heading' },
    ...data.liabilities.current.map(row('cl')),
    { key: 'cl-t', label: 'Total current liabilities', amounts: [data.liabilities.totalCurrent], kind: 'subtotal' },
    ...data.liabilities.longTerm.map(row('ll')),
    { key: 'l-t', label: 'Total liabilities', amounts: [data.liabilities.total], kind: 'total' },
    { key: 'e', label: 'Owner equity', amounts: [], kind: 'heading' },
    ...data.equity.lines.map(row('eq')),
    { key: 'e-t', label: 'Total equity', amounts: [data.equity.total], kind: 'total' },
    { key: 'le', label: 'Total liabilities and equity', amounts: [data.totalLiabilitiesAndEquity], kind: 'grand' },
  ];
  return (
    <>
      <div className={cn('mb-3 flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm', data.balanced ? 'bg-good-soft text-good' : 'bg-critical-soft text-critical')}>
        {data.balanced ? <CheckCircle2 className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
        <span className="font-medium">
          Assets {formatMoney(data.assets.total)} = Liabilities {formatMoney(data.liabilities.total)} + Equity {formatMoney(data.equity.total)}
        </span>
        {!data.balanced && <span>· out by {formatMoney(data.difference)}</span>}
        <LearnTip topic="assetsLiabilities">
          Of every dollar of assets on {formatDay(data.asOf)}, {data.assets.total ? formatPercent(data.liabilities.total / data.assets.total, 0) : '—'} is owed to others and the rest belongs to the owner.
        </LearnTip>
      </div>
      <Card flush><StatementTable caption="Balance sheet" columns={[`As of ${formatDay(data.asOf)}`]} lines={lines} /></Card>
      <p className="mt-2 text-xs text-ink-subtle">Retained earnings are computed from cumulative net income; there are no closing entries. <LearnTip topic="ownerEquity" /></p>
    </>
  );
}

export function CashFlowView({ data }: { data: CashFlowStatement }) {
  const lines: StatementLine[] = [{ key: 'b', label: 'Beginning cash (checking + savings)', amounts: [data.beginningCashCents], kind: 'subtotal' }];
  for (const s of data.sections) {
    lines.push({ key: `${s.key}-h`, label: s.label, amounts: [], kind: 'heading' });
    for (const i of s.items) lines.push({ key: `${s.key}-${i.label}`, label: i.label, amounts: [i.amountCents], indent: true });
    lines.push({ key: `${s.key}-t`, label: `Net cash from ${s.key} activities`, amounts: [s.totalCents], kind: 'subtotal' });
  }
  lines.push({ key: 'n', label: 'Net change in cash', amounts: [data.netChangeCents], kind: 'total' });
  lines.push({ key: 'e', label: 'Ending cash', amounts: [data.endingCashCents], kind: 'grand' });
  const operating = data.sections.find((s) => s.key === 'operating')?.totalCents ?? 0;
  return (
    <>
      <div className="mb-3"><LearnPanel topic="cashVsProfit">
        This period: net income {formatMoney(data.netIncomeCents)}, cash from operations {formatMoney(operating)}, total change in cash {formatMoney(data.netChangeCents)}.
      </LearnPanel></div>
      <Card flush><StatementTable caption="Cash flow statement" columns={[`${formatDay(data.range.from)} – ${formatDay(data.range.to)}`]} lines={lines} /></Card>
      {data.nonCash.length > 0 && (
        <Card className="mt-3" title="Non-cash investing and financing">
          <ul className="space-y-1 text-sm">{data.nonCash.map((n) => <li key={n.label} className="flex justify-between"><span>{n.label}</span><Money cents={n.amountCents} /></li>)}</ul>
        </Card>
      )}
      <p className={cn('mt-2 text-xs', data.reconciles ? 'text-ink-subtle' : 'text-critical')}>
        {data.reconciles ? 'Direct method. Beginning cash plus net change equals ending cash per the ledger.' : 'Warning: cash flow does not reconcile to the ledger.'}
      </p>
    </>
  );
}

export function TrialBalanceView({ data }: { data: TrialBalance }) {
  return (
    <>
      <div className="mb-3"><LearnPanel topic="debitsCredits">Total debits {formatMoney(data.totalDebits)} {data.balanced ? 'equal' : 'do not equal'} total credits {formatMoney(data.totalCredits)}.</LearnPanel></div>
      <Card flush>
        <DataTable caption="Trial balance" rows={data.rows} rowKey={(r) => r.code}
          columns={[
            { key: 'c', header: 'Account', cell: (r) => <span className="tabular">{r.code}</span> },
            { key: 'n', header: 'Name' },
            { key: 'd', header: 'Debit', numeric: true, cell: (r) => (r.debitCents ? <Money cents={r.debitCents} /> : '') },
            { key: 'cr', header: 'Credit', numeric: true, cell: (r) => (r.creditCents ? <Money cents={r.creditCents} /> : '') },
          ]}
          footer={<tr><td className="px-4 py-2" colSpan={2}>Total</td><td className="px-4 py-2 text-right"><Money cents={data.totalDebits} strong /></td><td className="px-4 py-2 text-right"><Money cents={data.totalCredits} strong /></td></tr>}
        />
      </Card>
    </>
  );
}

export function GeneralLedgerView({ data }: { data: GeneralLedger }) {
  if (data.accounts.length === 0) return <Card><p className="text-sm text-ink-muted">No activity in this period.</p></Card>;
  return (
    <div className="space-y-4">
      {data.truncated && <p className="text-sm text-warning">Showing the first 5,000 lines. Narrow the date range or choose an account.</p>}
      {data.accounts.map((a) => {
        const credit = a.normalBalance === 'CREDIT';
        const show = (v: number) => (credit ? -v : v);
        return (
          <Card key={a.accountId} flush title={<><span className="tabular mr-2 text-ink-subtle">{a.code}</span>{a.name}</>}
            action={<span className="text-xs text-ink-muted">Opening <Money cents={show(a.openingCents)} className="text-ink" /> · Closing <Money cents={show(a.closingCents)} strong className="text-ink" /></span>}>
            <DataTable dense caption={`${a.name} ledger`} rows={a.lines} rowKey={(l) => `${l.entryId}-${l.balanceCents}-${l.debitCents}`}
              empty={<p className="px-4 py-2 text-sm text-ink-muted">No transactions in range.</p>}
              columns={[
                { key: 'd', header: 'Date', cell: (l) => <span className="whitespace-nowrap">{formatDay(l.date)}</span> },
                { key: 'n', header: 'Entry', cell: (l) => <Link to={`/finance/journal/${l.entryId}`} className="tabular text-accent-strong hover:underline">{l.number}</Link> },
                { key: 'm', header: 'Memo', cell: (l) => <span className="text-ink-muted">{l.memo}{l.vendor ? ` · ${l.vendor}` : ''}</span> },
                { key: 'dr', header: 'Debit', numeric: true, cell: (l) => (l.debitCents ? <Money cents={l.debitCents} /> : '') },
                { key: 'cr', header: 'Credit', numeric: true, cell: (l) => (l.creditCents ? <Money cents={l.creditCents} /> : '') },
                { key: 'b', header: 'Balance', numeric: true, cell: (l) => <Money cents={show(l.balanceCents)} /> },
              ]} />
          </Card>
        );
      })}
    </div>
  );
}

export function ExpenseReportView({ data }: { data: ExpenseReport }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2" flush title="Expenses by account" description={`${formatMoney(data.totalCents)} total · ${data.revenueCents ? formatPercent(data.totalCents / data.revenueCents) : '—'} of revenue`}>
        <DataTable caption="Expenses by account" rows={data.accounts} rowKey={(r) => r.code} columns={[
          { key: 'n', header: 'Account', cell: (r) => <span><span className="tabular mr-2 text-ink-subtle">{r.code}</span>{r.name}</span> },
          { key: 'c', header: 'Category', cell: (r) => <span className="text-ink-muted">{r.category}</span> },
          { key: 'a', header: 'Amount', numeric: true, cell: (r) => <Money cents={r.amountCents} /> },
          { key: 'p', header: '% of revenue', numeric: true, cell: (r) => (data.revenueCents ? formatPercent(r.amountCents / data.revenueCents) : '—') },
        ]} />
      </Card>
      <div className="space-y-5">
        <Card title="By category">
          <ul className="space-y-1.5 text-sm">{data.categories.map((c) => <li key={c.category} className="flex justify-between gap-2"><span className="text-ink">{c.category}</span><Money cents={c.amountCents} /></li>)}</ul>
        </Card>
        <Card title="Top vendors" description="Bills posted, incl. inventory purchases">
          <ul className="space-y-1.5 text-sm">{data.vendors.slice(0, 10).map((v) => <li key={v.vendorId} className="flex justify-between gap-2"><span className="truncate text-ink">{v.name}</span><Money cents={v.amountCents} /></li>)}</ul>
        </Card>
      </div>
    </div>
  );
}

function VarianceCell({ row }: { row: Pick<VarianceRow, 'varianceCents' | 'favorable' | 'ratio'> }) {
  if (row.varianceCents === 0) return <span className="text-ink-subtle">On budget</span>;
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap font-medium', row.favorable ? 'text-good' : 'text-critical')}>
      {row.favorable ? '▲' : '▼'} <Money cents={Math.abs(row.varianceCents)} />
      {row.ratio !== null && <span className="text-xs font-normal">({formatPercent(Math.abs(row.ratio), 0)})</span>}
      <span className="sr-only">{row.favorable ? 'favorable' : 'unfavorable'}</span>
    </span>
  );
}

export function BudgetVsActualView({ data }: { data: BudgetVsActual }) {
  const table = (rows: VarianceRow[], caption: string) => (
    <DataTable caption={caption} rows={rows} rowKey={(r) => r.accountId} columns={[
      { key: 'n', header: 'Account', cell: (r) => <span><span className="tabular mr-2 text-ink-subtle">{r.code}</span>{r.name}</span> },
      { key: 'b', header: 'Budget', numeric: true, cell: (r) => <Money cents={r.budgetCents} /> },
      { key: 'a', header: 'Actual', numeric: true, cell: (r) => <Money cents={r.actualCents} /> },
      { key: 'v', header: 'Variance', numeric: true, cell: (r) => <VarianceCell row={r} /> },
    ]} />
  );
  const t = data.totals;
  return (
    <>
      <div className="mb-3"><LearnPanel topic="budgets" /></div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {([['Revenue', t.revenue], ['Expenses', t.expenses], ['Net income', t.netIncome]] as const).map(([label, v]) => (
          <Card key={label}>
            <p className="text-xs text-ink-muted">{label}</p>
            <p className="mt-1 text-lg font-semibold"><Money cents={v.actualCents} /> <span className="text-sm font-normal text-ink-muted">vs <Money cents={v.budgetCents} /></span></p>
            <p className="mt-0.5 text-sm"><VarianceCell row={v} /></p>
          </Card>
        ))}
      </div>
      <div className="space-y-4">
        <Card flush title="Revenue targets">{table(data.revenue, 'Revenue budget vs actual')}</Card>
        <Card flush title="Expense limits">{table(data.expenses, 'Expense budget vs actual')}</Card>
      </div>
    </>
  );
}
