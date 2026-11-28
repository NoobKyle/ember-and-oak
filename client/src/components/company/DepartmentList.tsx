import { Building2 } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import type { DepartmentSummary } from '@/types';

export function DepartmentList({ departments }: { departments: DepartmentSummary[] }) {
  if (departments.length === 0) {
    return <EmptyState icon={Building2} title="No departments yet" />;
  }

  return (
    <ul className="divide-y divide-espresso-100">
      {departments.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="font-medium text-espresso-900">{d.name}</p>
            <p className="truncate text-xs text-espresso-500">
              {d.manager ? `Led by ${d.manager.firstName} ${d.manager.lastName}` : 'No manager assigned'}
            </p>
          </div>
          <span className="shrink-0 text-xs tabular-nums text-espresso-600">
            {d.employeeCount} {d.employeeCount === 1 ? 'person' : 'people'}
          </span>
        </li>
      ))}
    </ul>
  );
}
