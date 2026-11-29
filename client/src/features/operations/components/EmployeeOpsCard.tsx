import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { useEmployeeOps } from '@/hooks/useOperations';
import { formatDay } from '@/utils/format';
import { IncidentStatusBadge } from './common';

/** Shown on the employee profile: what this person owns or has done in Operations. */
export function EmployeeOpsCard({ employeeId }: { employeeId: string }) {
  const q = useEmployeeOps(employeeId);
  const o = q.data;
  if (!o) return null;
  return (
    <Card title="Operations">
      <p className="text-sm text-ink-muted">Last 30 days: signed off <span className="font-medium text-ink">{o.checklistsSignedOff30d}</span> checklists and completed <span className="font-medium text-ink">{o.itemsCompleted30d}</span> checklist items.</p>
      {o.openTasks.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Open tasks</p>
          <ul className="mt-1 space-y-1 text-sm">{o.openTasks.map((t) => <li key={t.id} className="flex justify-between gap-2"><Link className="text-accent-strong hover:underline" to={`/operations/tasks?task=${t.id}`}>{t.title}</Link><span className={`shrink-0 text-xs ${t.isOverdue ? 'font-medium text-critical' : 'text-ink-muted'}`}>{formatDay(t.dueDate, 'short')}</span></li>)}</ul>
        </div>
      )}
      {o.certifications.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Certifications</p>
          <ul className="mt-1 space-y-1 text-sm">{o.certifications.map((c) => <li key={c.id} className="flex justify-between gap-2"><Link className="text-accent-strong hover:underline" to={`/legal/records/${c.id}`}>{c.title.split(' – ')[0]}</Link><span className={`shrink-0 text-xs ${c.expiringSoon ? 'font-medium text-warning' : 'text-ink-muted'}`}>{c.expiresOn ? `expires ${formatDay(c.expiresOn, 'short')}` : ''}</span></li>)}</ul>
        </div>
      )}
      {o.incidents.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Incidents</p>
          <ul className="mt-1 space-y-1 text-sm">{o.incidents.map((i) => <li key={i.id} className="flex items-center justify-between gap-2"><Link className="truncate text-accent-strong hover:underline" to={`/operations/incidents/${i.id}`}>{i.number} {i.title}</Link><span className="flex shrink-0 items-center gap-1 text-xs text-ink-muted">{i.role}<IncidentStatusBadge status={i.status} /></span></li>)}</ul>
        </div>
      )}
    </Card>
  );
}
