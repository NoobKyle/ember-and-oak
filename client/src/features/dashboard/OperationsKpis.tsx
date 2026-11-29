import { Boxes, ShieldCheck, Truck, Users, Wrench } from 'lucide-react';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import type { DashboardSummary } from '@/types';
import { formatDay, formatMoney } from '@/utils/format';

export function OperationsKpis({ summary, loading }: { summary: DashboardSummary | undefined; loading: boolean }) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}
      </div>
    );
  }

  const o = summary.operations;
  const overdueNote = (n: number, word: string) =>
    n > 0 ? <span className="font-medium text-critical">{n} {word}</span> : <span>None overdue</span>;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <KpiCard size="sm" label="Active employees" icon={Users} value={String(o.activeEmployees)} href="/employees" />
      <KpiCard size="sm" label="Active vendors" icon={Truck} value={String(o.activeVendors)} href="/vendors" />
      <KpiCard size="sm" label="Registered assets" icon={Boxes} value={String(o.assets.count)}
        footnote={`${formatMoney(o.assets.costCents)} at cost`} href="/inventory" />
      <KpiCard size="sm" label="Open maintenance" icon={Wrench} value={String(o.maintenance.open)}
        footnote={overdueNote(o.maintenance.overdue, 'overdue')} href="/inventory" />
      <KpiCard size="sm" label="Compliance due (60 days)" icon={ShieldCheck} value={String(o.compliance.dueWithin60Days)}
        footnote={
          o.compliance.overdue > 0
            ? overdueNote(o.compliance.overdue, 'overdue')
            : o.compliance.nextDue ? `Next: ${formatDay(o.compliance.nextDue.dueDate, 'short')}` : 'Nothing scheduled'
        }
        href="/legal" />
    </div>
  );
}
