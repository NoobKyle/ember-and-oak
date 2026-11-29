import { PAYROLL_TAX_DISCLAIMER } from '@ember/shared';
import { Banknote, HandCoins, Landmark, Receipt, Scale, TrendingUp, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { axisProps, CHART, SERIES } from '@/components/charts/chartTheme';
import { Card } from '@/components/ui/Card';
import { ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFinanceOverview } from '@/hooks/useFinance';
import { computeDelta, formatCompactCurrency, formatDay, formatMoney } from '@/utils/format';
import type { AgingKey, FinanceOverview } from '../types';

const SERIES_MONTHLY = [
  { key: 'revenue', label: 'Revenue', color: SERIES.copper },
  { key: 'expenses', label: 'Expenses', color: SERIES.blue },
] as const;

const AGING_LABELS: Array<{ key: AgingKey; label: string }> = [
  { key: 'current', label: 'Current' }, { key: 'd1_30', label: '1–30' }, { key: 'd31_60', label: '31–60' },
  { key: 'd61_90', label: '61–90' }, { key: 'd90p', label: '90+' },
];

export function FinanceOverviewPage() {
  const [year, setYear] = useState<number | undefined>();
  const query = useFinanceOverview(year);
  const data = query.data;
  const years = data?.annual.map((a) => a.year) ?? [];

  return (
    <>
      <PageHeader
        title="Finance"
        subtitle={data ? `Accrual basis · balances as of ${formatDay(data.asOf)} · latest closed month ${data.latestClosedMonth.label}` : 'Loading…'}
        actions={
          years.length > 0 && (
            <select aria-label="Fiscal year" value={data?.year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 rounded-md border border-line-strong bg-surface px-3 text-sm">
              {years.map((y) => <option key={y} value={y}>FY{y}</option>)}
            </select>
          )
        }
      />
      {query.isError && <ErrorMessage error={query.error} onRetry={() => query.refetch()} />}
      <Kpis data={data} loading={query.isPending} />

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <MonthlyChart data={data} state={query} />
        </div>
        <AnnualChart data={data} state={query} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <AgingCard title="Payables aging" topic="accountsPayable" totals={data?.aging.payables.totals} total={data?.aging.payables.totalCents} href="/finance/payables?tab=aging" />
        <AgingCard title="Receivables aging" topic="accountsReceivable" totals={data?.aging.receivables.totals} total={data?.aging.receivables.totalCents} href="/finance/receivables?tab=aging" />
      </div>

      <p className="mt-5 text-xs text-ink-subtle">{PAYROLL_TAX_DISCLAIMER}</p>
    </>
  );
}

function Kpis({ data, loading }: { data?: FinanceOverview; loading: boolean }) {
  if (loading || !data) {
    return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>;
  }
  const k = data.kpis;
  const m = data.latestClosedMonth.label.split(' ')[0];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Cash (checking + savings)" icon={Wallet} value={formatMoney(k.cashCents)} delta={computeDelta(k.cashCents, k.priorCashCents, 'up')} deltaLabel="vs prior month-end" />
        <KpiCard label="Accounts payable" icon={Banknote} value={formatMoney(k.accountsPayableCents)} href="/finance/payables" footnote="Owed to vendors" />
        <KpiCard label="Accounts receivable" icon={HandCoins} value={formatMoney(k.accountsReceivableCents)} href="/finance/receivables" footnote="Owed by customers" />
        <KpiCard label="Total liabilities" icon={Scale} value={formatMoney(k.totalLiabilitiesCents)} href="/finance/reports/balance-sheet" footnote="Incl. loans and payroll taxes" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label={`Revenue · ${m}`} icon={TrendingUp} value={formatMoney(k.month.revenue)} delta={computeDelta(k.month.revenue, k.priorMonth.revenue, 'up')} footnote={`YTD ${formatMoney(k.ytd.revenue)}`} />
        <KpiCard label={`Expenses · ${m}`} icon={Receipt} value={formatMoney(k.month.expenses)} delta={computeDelta(k.month.expenses, k.priorMonth.expenses, 'down')} footnote={`YTD ${formatMoney(k.ytd.expenses)}`} />
        <KpiCard label={`Net income · ${m}`} icon={Landmark} value={formatMoney(k.month.netIncome)} delta={computeDelta(k.month.netIncome, k.priorMonth.netIncome, 'up')} footnote={`YTD ${formatMoney(k.ytd.netIncome)}`} href="/finance/reports/income-statement" />
        <KpiCard label={`Payroll costs · ${m}`} icon={Users} value={formatMoney(k.month.payroll)} delta={computeDelta(k.month.payroll, k.priorMonth.payroll, 'none')} footnote="Wages + employer taxes*" />
      </div>
    </div>
  );
}

function MonthlyChart({ data, state }: { data?: FinanceOverview; state: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown } }) {
  const rows = data?.monthly ?? [];
  return (
    <ChartCard
      title={`Monthly results · FY${data?.year ?? ''}`}
      subtitle="Revenue and expenses by month; open months exclude month-end close entries"
      legend={SERIES_MONTHLY.map((s) => ({ label: s.label, color: s.color }))}
      state={state}
      isEmpty={rows.length === 0}
      table={{
        caption: 'Monthly revenue, expenses and net income',
        rows,
        rowKey: (r) => r.month,
        columns: [
          { key: 'm', header: 'Month', cell: (r) => `${r.label}${r.closed ? '' : ' (open)'}` },
          { key: 'r', header: 'Revenue', numeric: true, cell: (r) => <Money cents={r.revenue} decimals={false} /> },
          { key: 'e', header: 'Expenses', numeric: true, cell: (r) => <Money cents={r.expenses} decimals={false} /> },
          { key: 'n', header: 'Net income', numeric: true, cell: (r) => <Money cents={r.netIncome} decimals={false} strong /> },
        ],
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => formatCompactCurrency(v)} />
          <Tooltip
            cursor={{ fill: CHART.cursor }}
            content={({ active, payload }) => {
              const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
              if (!r) return null;
              return (
                <ChartTooltip
                  title={`${r.label} ${r.month.slice(0, 4)}${r.closed ? '' : ' · open'}`}
                  rows={[
                    { label: 'Revenue', value: formatMoney(r.revenue), color: SERIES.copper },
                    { label: 'Expenses', value: formatMoney(r.expenses), color: SERIES.blue },
                    { label: 'Net income', value: formatMoney(r.netIncome), emphasis: true },
                  ]}
                />
              );
            }}
          />
          {SERIES_MONTHLY.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function AnnualChart({ data, state }: { data?: FinanceOverview; state: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown } }) {
  const rows = (data?.annual ?? []).map((a) => ({ ...a, label: `${a.year}${a.partial ? ' YTD' : ''}` }));
  return (
    <ChartCard
      title="Annual comparison"
      subtitle="Full years; the current year is year to date"
      legend={SERIES_MONTHLY.map((s) => ({ label: s.label, color: s.color }))}
      state={state}
      isEmpty={rows.length === 0}
      table={{
        caption: 'Annual revenue, expenses and net income',
        rows,
        rowKey: (r) => String(r.year),
        columns: [
          { key: 'y', header: 'Year', cell: (r) => r.label },
          { key: 'r', header: 'Revenue', numeric: true, cell: (r) => <Money cents={r.revenue} decimals={false} /> },
          { key: 'e', header: 'Expenses', numeric: true, cell: (r) => <Money cents={r.expenses} decimals={false} /> },
          { key: 'n', header: 'Net income', numeric: true, cell: (r) => <Money cents={r.netIncome} decimals={false} strong /> },
        ],
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => formatCompactCurrency(v)} />
          <Tooltip
            cursor={{ fill: CHART.cursor }}
            content={({ active, payload }) => {
              const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
              if (!r) return null;
              return (
                <ChartTooltip
                  title={r.label}
                  rows={[
                    { label: 'Revenue', value: formatMoney(r.revenue), color: SERIES.copper },
                    { label: 'Expenses', value: formatMoney(r.expenses), color: SERIES.blue },
                    { label: 'Net income', value: formatMoney(r.netIncome), emphasis: true },
                  ]}
                />
              );
            }}
          />
          {SERIES_MONTHLY.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function AgingCard({ title, topic, totals, total, href }: { title: string; topic: 'accountsPayable' | 'accountsReceivable'; totals?: Record<AgingKey, number>; total?: number; href: string }) {
  return (
    <Card
      title={<span className="inline-flex items-center gap-1">{title} <LearnTip topic={topic} /></span>}
      description={total !== undefined ? `${formatMoney(total)} outstanding` : undefined}
      action={<Link to={href} className="text-xs font-medium text-accent-strong hover:underline">Details</Link>}
    >
      <dl className="grid grid-cols-5 gap-2 text-center">
        {AGING_LABELS.map((b) => (
          <div key={b.key} className="rounded-md bg-surface-muted px-1 py-2">
            <dt className="text-[11px] text-ink-muted">{b.label}</dt>
            <dd className={`mt-0.5 text-sm font-semibold ${b.key !== 'current' && (totals?.[b.key] ?? 0) > 0 ? 'text-critical' : 'text-ink'}`}>
              {totals ? formatCompactCurrency(totals[b.key]) : '—'}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
