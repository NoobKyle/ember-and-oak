import { History } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Skeleton } from '@/components/ui/Feedback';
import { useRecentActivity } from '@/hooks/useDashboard';
import { formatDay, formatMoney, humanize } from '@/utils/format';

const TYPE_DOT: Record<string, string> = {
  ISSUE: 'bg-critical',
  FINANCIAL: 'bg-accent',
  VENDOR: 'bg-info',
  HR: 'bg-good',
  OPERATIONS: 'bg-ink-subtle',
  MILESTONE: 'bg-brown',
};

export function RecentActivity() {
  const query = useRecentActivity();
  return (
    <Card title="Recent business events" description="Company timeline">
      <QueryState
        query={query}
        loading={<div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>}
        isEmpty={(d) => d.length === 0}
        empty={<EmptyState icon={History} compact title="No events yet" />}
      >
        {(events) => (
          <ol className="space-y-3">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3">
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${TYPE_DOT[e.type] ?? 'bg-ink-subtle'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{e.title}</p>
                  <p className="text-xs text-ink-muted">
                    {formatDay(e.date)} · {humanize(e.type)}
                    {e.amountCents ? ` · ${formatMoney(e.amountCents)}` : ''}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{e.description}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </QueryState>
    </Card>
  );
}
