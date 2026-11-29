import { CheckCircle2, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { SeverityBadge } from '@/components/ui/StatusBadge';
import { useActionItems } from '@/hooks/useDashboard';
import type { ActionItem } from '@/types';
import { CATEGORY_LABELS, countBySeverity, filterActionItems, SEVERITY_META, type ActionFilter } from '@/utils/actionItems';
import { cn } from '@/utils/cn';
import { formatDay, formatDueIn, formatMoney } from '@/utils/format';

const FILTERS: Array<{ key: ActionFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'urgent', label: 'Urgent' },
  { key: 'payables', label: 'Payables' },
  { key: 'receivables', label: 'Receivables' },
  { key: 'compliance', label: 'Compliance' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'people', label: 'People' },
  { key: 'finance', label: 'Finance' },
];

/** The owner's prioritized to-do list, generated from live records. */
export function ActionItemsPanel() {
  const query = useActionItems();
  const [filter, setFilter] = useState<ActionFilter>('all');
  const items = query.data ? filterActionItems(query.data, filter) : [];
  const counts = query.data ? countBySeverity(query.data) : [];
  const available = FILTERS.filter((f) => f.key === 'all' || f.key === 'urgent' || query.data?.some((i) => i.category === f.key));

  return (
    <section className="flex flex-col rounded-lg border border-line bg-surface" aria-labelledby="action-items-title">
      <header className="border-b border-line px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="action-items-title" className="text-sm font-semibold text-ink">Owner’s action items</h2>
          {query.data && <span className="text-xs text-ink-muted">{query.data.length} open</span>}
        </div>
        {query.data && query.data.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-muted">
            {counts.filter((c) => c.count > 0).map((c) => (
              <span key={c.severity}>
                <span className="font-medium text-ink">{c.count}</span> {SEVERITY_META[c.severity].label.toLowerCase()}
              </span>
            ))}
          </p>
        )}
        {query.data && query.data.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1" role="group" aria-label="Filter action items">
            {available.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
                className={cn(
                  'rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                  filter === f.key ? 'bg-ink text-white ring-ink' : 'text-ink-muted ring-line hover:text-ink',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="flex-1">
        {query.isPending ? (
          <ul className="divide-y divide-line">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="px-4 py-3">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="mt-2 h-3 w-1/2" />
              </li>
            ))}
          </ul>
        ) : query.isError ? (
          <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>
        ) : items.length === 0 ? (
          <EmptyState icon={CheckCircle2} compact title="Nothing needs attention" message={filter === 'all' ? 'Every bill, filing and task is on track.' : 'No items in this category.'} />
        ) : (
          <ul className="max-h-[640px] divide-y divide-line overflow-y-auto">
            {items.map((item) => <ActionRow key={item.id} item={item} />)}
          </ul>
        )}
      </div>
    </section>
  );
}

function ActionRow({ item }: { item: ActionItem }) {
  const overdue = (item.daysUntilDue ?? 0) < 0;
  return (
    <li>
      <Link to={item.link} className="group flex gap-3 px-4 py-3 hover:bg-surface-muted">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={item.severity} />
            <span className="text-[11px] font-medium uppercase tracking-wide text-ink-subtle">{CATEGORY_LABELS[item.category]}</span>
          </div>
          <p className="mt-1 text-sm font-medium text-ink group-hover:text-accent-strong">{item.title}</p>
          <p className="mt-0.5 truncate text-xs text-ink-muted" title={item.detail}>{item.detail}</p>
          {(item.dueDate || item.amountCents !== null) && (
            <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
              {item.dueDate && (
                <span className={overdue ? 'font-medium text-critical' : 'text-ink-muted'}>
                  {formatDueIn(item.daysUntilDue)} · {formatDay(item.dueDate, 'short')}
                </span>
              )}
              {item.amountCents !== null && <span className="tabular font-medium text-ink">{formatMoney(item.amountCents)}</span>}
            </p>
          )}
        </div>
        <ChevronRight className="mt-1 size-4 shrink-0 text-ink-subtle group-hover:text-ink" aria-hidden />
      </Link>
    </li>
  );
}
