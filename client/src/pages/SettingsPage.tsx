import { Activity, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { DepartmentList } from '@/components/company/DepartmentList';
import { Card } from '@/components/ui/Card';
import { QueryState } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { useCompany, useDepartments } from '@/hooks/useCompany';
import { formatAddress, formatDay, humanize } from '@/utils/format';

export function SettingsPage() {
  const company = useCompany();
  const departments = useDepartments({ status: 'ACTIVE' });

  return (
    <>
      <PageHeader title="Company settings" subtitle="Company profile, departments and system status" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Company profile" description="Editing arrives with user roles and permissions">
          <QueryState query={company}>
            {(c) => (
              <div className="flex flex-col gap-5 sm:flex-row">
                {c.logoUrl && <img src={c.logoUrl} alt={`${c.name} logo`} className="h-14 w-auto self-start" />}
                <dl className="grid flex-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {[
                    ['Legal name', c.legalName],
                    ['Entity', `${c.entityType} · ${humanize(c.ownership)} · ${c.formationState ?? ''}`],
                    ['Industry', c.industry],
                    ['Address', formatAddress(c)],
                    ['Formed', c.formedOn && formatDay(c.formedOn)],
                    ['Opened', c.openedOn && formatDay(c.openedOn)],
                    ['Accounting', `${humanize(c.accountingMethod)} basis · ${c.currency}`],
                    ['Time zone', c.timezone],
                    ['Phone', c.phone],
                    ['Email', c.email],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
                      <dd className="mt-0.5 text-ink">{value || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </QueryState>
        </Card>

        <div className="space-y-5">
          <Card title="Departments">
            <QueryState query={departments}>{(d) => <DepartmentList departments={d} />}</QueryState>
          </Card>
          <Link to="/settings/system" className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 hover:bg-surface-muted">
            <Activity className="size-4 text-ink-subtle" aria-hidden />
            <span className="flex-1 text-sm font-medium text-ink">System status</span>
            <ChevronRight className="size-4 text-ink-subtle" aria-hidden />
          </Link>
        </div>
      </div>
    </>
  );
}
