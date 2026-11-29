import { Info } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { ErrorMessage } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { PeriodSelector } from '@/components/ui/PeriodSelector';
import { ActionItemsPanel } from '@/features/dashboard/ActionItemsPanel';
import { CashFlowCard, ExpenseBreakdownCard, ExpenseTrendCard, RevenueTrendCard } from '@/features/dashboard/DashboardCharts';
import { FinancialKpis } from '@/features/dashboard/FinancialKpis';
import { OperationsKpis } from '@/features/dashboard/OperationsKpis';
import { RecentActivity } from '@/features/dashboard/RecentActivity';
import { useCompany } from '@/hooks/useCompany';
import { useDashboardSummary } from '@/hooks/useDashboard';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { formatDay } from '@/utils/format';

/** Owner-focused overview: KPIs for one accounting period, trends, and the action list. */
export function DashboardPage() {
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? undefined;
  const summary = useDashboardSummary(month);
  const { data: company } = useCompany();
  const { data: user } = useCurrentUser();
  const period = summary.data?.period;

  const setMonth = (m: string) => setParams(m === latestClosed(summary.data?.periods) ? {} : { month: m }, { replace: true });
  const firstTradingMonth = company?.openedOn?.slice(0, 7);

  return (
    <>
      <PageHeader
        title={user ? `Good morning, ${user.firstName}` : 'Overview'}
        subtitle={
          summary.data
            ? `${company?.name ?? ''} · ${period?.label} ${period?.closed ? 'results' : 'month to date'} · books through ${formatDay(summary.data.businessDate)}`
            : 'Loading company overview…'
        }
        actions={
          summary.data && period && (
            <PeriodSelector periods={summary.data.periods} value={period.month} onChange={setMonth} fromMonth={firstTradingMonth} />
          )
        }
      />

      {summary.isError && <ErrorMessage error={summary.error} onRetry={() => summary.refetch()} className="mb-4" />}

      {period && !period.closed && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-info/20 bg-info-soft px-3 py-2 text-sm text-info">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            {period.label} is an open period. Cost of goods, depreciation and month-end accruals post at close, so expenses and
            operating income are incomplete.
          </p>
        </div>
      )}

      <div className="space-y-5">
        <section aria-label="Financial summary" className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Financial · {period?.label ?? '—'}</h2>
          <FinancialKpis summary={summary.data} loading={summary.isPending} />
        </section>

        <section aria-label="Operations summary" className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Operations · today</h2>
          <OperationsKpis summary={summary.data} loading={summary.isPending} />
        </section>

        <div className="grid gap-5 xl:grid-cols-3">
          <div className="space-y-5 xl:col-span-2">
            <RevenueTrendCard selectedMonth={period?.month} />
            <CashFlowCard />
            <div className="grid gap-5 lg:grid-cols-2">
              <ExpenseTrendCard />
              <ExpenseBreakdownCard period={period} />
            </div>
          </div>
          <aside className="space-y-5">
            <ActionItemsPanel />
            <RecentActivity />
          </aside>
        </div>
      </div>
    </>
  );
}

function latestClosed(periods?: Array<{ month: string; closed: boolean }>): string | undefined {
  return periods ? [...periods].reverse().find((p) => p.closed)?.month : undefined;
}
