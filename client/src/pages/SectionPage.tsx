import { ChevronRight, Hammer } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { SeverityBadge } from '@/components/ui/StatusBadge';
import { useActionItems } from '@/hooks/useDashboard';
import { sectionByKey } from '@/layouts/sections';
import type { ActionCategory } from '@/types';
import { formatDueIn, formatMoney } from '@/utils/format';

/** Which action-item categories belong to each section. */
const SECTION_CATEGORIES: Record<string, ActionCategory[]> = {
  finance: ['payables', 'receivables', 'finance'],
  employees: ['people'],
  vendors: ['contracts', 'payables'],
  inventory: ['maintenance'],
  legal: ['compliance', 'contracts'],
};

/**
 * Placeholder for a module scheduled for a later chunk. It still shows live
 * records for the section so navigation from the dashboard is useful today.
 */
export function SectionPage({ sectionKey }: { sectionKey: string }) {
  const section = sectionByKey(sectionKey);
  const categories = SECTION_CATEGORIES[sectionKey] ?? [];
  const actions = useActionItems();
  const Icon = section.icon;

  return (
    <>
      <PageHeader title={section.label} subtitle={section.description} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={categories.length ? 'Needs attention' : 'Overview'}
          description={categories.length ? 'Open items for this area, from live records' : undefined}
          flush
        >
          {categories.length === 0 ? (
            <EmptyState icon={Icon} title={`${section.label} module`} message="Detailed screens for this area arrive in a later release." />
          ) : (
            <QueryState
              query={actions}
              isEmpty={(items) => !items.some((i) => categories.includes(i.category))}
              empty={<EmptyState icon={Icon} compact title="Nothing open in this area" />}
            >
              {(items) => (
                <ul className="divide-y divide-line">
                  {items.filter((i) => categories.includes(i.category)).map((i) => (
                    <li key={i.id}>
                      <Link to={i.link} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-surface-muted">
                        <SeverityBadge severity={i.severity} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink group-hover:text-accent-strong">{i.title}</span>
                          <span className="block truncate text-xs text-ink-muted">{i.detail}</span>
                        </span>
                        <span className="hidden shrink-0 text-right text-xs text-ink-muted sm:block">
                          {i.amountCents !== null && <span className="tabular block font-medium text-ink">{formatMoney(i.amountCents)}</span>}
                          {formatDueIn(i.daysUntilDue)}
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </QueryState>
          )}
        </Card>

        <Card title="Planned for this module" description="Scheduled for an upcoming development phase">
          <div className="mb-3 flex items-center gap-2 text-xs text-ink-muted">
            <Hammer className="size-3.5" aria-hidden /> In development
          </div>
          <ul className="space-y-2 text-sm text-ink">
            {section.capabilities.map((c) => (
              <li key={c} className="flex gap-2">
                <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                {c}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
