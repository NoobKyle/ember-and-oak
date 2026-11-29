import { Banknote, HandCoins, Landmark, Receipt, TrendingUp, Users, Wallet } from 'lucide-react';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import type { DashboardSummary } from '@/types';
import { computeDelta, formatDay, formatMoney, formatMonthShort, formatPercent, priorMonth } from '@/utils/format';

interface Props {
  summary: DashboardSummary | undefined;
  loading: boolean;
}

/** Income statement metrics for the period, then balance-sheet positions at period end. */
export function FinancialKpis({ summary, loading }: Props) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => <KpiCardSkeleton key={i} />)}
      </div>
    );
  }

  const f = summary.financial;
  const vs = `vs ${formatMonthShort(priorMonth(summary.period.month))}`;
  const margin = f.revenue.value ? f.operatingIncome.value / f.revenue.value : 0;
  const payrollShare = f.revenue.value ? f.payroll.value / f.revenue.value : 0;
  const asOf = `at ${formatDay(summary.balancesAsOf, 'short')}`;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
      <KpiCard label="Revenue" icon={TrendingUp} value={formatMoney(f.revenue.value)}
        delta={computeDelta(f.revenue.value, f.revenue.prior, 'up')} deltaLabel={vs} href="/finance" />
      <KpiCard label="Expenses" icon={Receipt} value={formatMoney(f.expenses.value)}
        delta={computeDelta(f.expenses.value, f.expenses.prior, 'down')} deltaLabel={vs} href="/finance" />
      <KpiCard label="Operating income" icon={Landmark} value={formatMoney(f.operatingIncome.value)}
        delta={computeDelta(f.operatingIncome.value, f.operatingIncome.prior, 'up')}
        footnote={`${formatPercent(margin)} margin`} href="/finance" />
      <KpiCard label="Payroll expense" icon={Users} value={formatMoney(f.payroll.value)}
        delta={computeDelta(f.payroll.value, f.payroll.prior, 'none')}
        footnote={`${formatPercent(payrollShare)} of revenue`} href="/employees" />
      <KpiCard label="Cash balance" icon={Wallet} value={formatMoney(f.cash.value)}
        delta={computeDelta(f.cash.value, f.cash.prior, 'up')} deltaLabel={asOf} href="/finance" />
      <KpiCard label="Accounts payable" icon={Banknote} value={formatMoney(f.accountsPayable.value)}
        footnote={
          f.overduePayables.count > 0
            ? <span className="font-medium text-critical">{f.overduePayables.count} overdue · {formatMoney(f.overduePayables.amountCents)}</span>
            : asOf
        }
        href="/finance" />
      <KpiCard label="Accounts receivable" icon={HandCoins} value={formatMoney(f.accountsReceivable.value)}
        footnote={
          f.overdueReceivables.count > 0
            ? <span className="font-medium text-critical">{f.overdueReceivables.count} overdue · {formatMoney(f.overdueReceivables.amountCents)}</span>
            : asOf
        }
        href="/finance" />
    </div>
  );
}
