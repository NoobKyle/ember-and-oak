import { ChevronRight, FileBarChart } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { REPORTS } from '@/features/finance/reports/catalog';

/** Report catalog. Financial statements live in Finance; operating reports arrive with later modules. */
export function ReportsLandingPage() {
  return (
    <>
      <PageHeader title="Reports" subtitle="Financial statements generated from the general ledger. Each can be exported to CSV or printed." />
      <Card flush title="Financial statements">
        <ul className="divide-y divide-line">
          {REPORTS.map((r) => (
            <li key={r.key}>
              <Link to={`/finance/reports/${r.key}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-surface-muted">
                <FileBarChart className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink group-hover:text-accent-strong">{r.label}</span>
                  <span className="block text-xs text-ink-muted">{r.description}</span>
                </span>
                <ChevronRight className="size-4 text-ink-subtle" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-4 text-sm text-ink-muted">Operating reports (sales by daypart, labor vs. sales, inventory turns) arrive with the Operations and Inventory modules.</p>
    </>
  );
}
