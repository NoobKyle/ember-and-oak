import { Building2 } from 'lucide-react';
import { EmptyState } from '@/components/ui/Feedback';
import type { DepartmentSummary } from '@/types';

export function DepartmentList({ departments }: { departments: DepartmentSummary[] }) {
  if (departments.length === 0) return <EmptyState icon={Building2} compact title="No departments yet" />;

  return (
    <ul className="divide-y divide-line">
      {departments.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-4 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium text-ink">{d.name}</p>
            <p className="truncate text-xs text-ink-muted">
              {d.manager ? `Led by ${d.manager.firstName} ${d.manager.lastName}` : 'No manager assigned'}
            </p>
          </div>
          <span className="tabular shrink-0 text-xs text-ink-muted">
            {d.employeeCount} {d.employeeCount === 1 ? 'person' : 'people'}
          </span>
        </li>
      ))}
    </ul>
  );
}
