import { AlertOctagon, AlertTriangle, CheckCircle2, Circle, Clock, Info, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Field, SelectInput } from '@/components/ui/Fields';
import { TabNav } from '@/components/ui/Navigation';
import { useEmployees } from '@/hooks/useHr';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { humanize } from '@/utils/format';
import type { IncidentSeverity, IncidentStatus, RunStatus, SopStatus, TaskStatus } from '../types';

export const OPERATIONS_TABS = [
  { to: '/operations', label: 'Overview', end: true },
  { to: '/operations/checklists', label: 'Checklists & logs' },
  { to: '/operations/tasks', label: 'Tasks' },
  { to: '/operations/maintenance', label: 'Maintenance' },
  { to: '/operations/incidents', label: 'Incidents' },
  { to: '/operations/sops', label: 'SOPs' },
  { to: '/operations/daily-report', label: 'Daily report' },
];

export function OperationsTabs() {
  return <div className="print:hidden"><TabNav items={OPERATIONS_TABS} label="Operations sections" /></div>;
}

const isManagerTitle = (title: string) => /owner|manager/i.test(title);

/**
 * "Completed by / acting as" picker. There is no login yet, so every action records the employee
 * who did it. Defaults to the given employee, else the signed-in owner.
 */
export function PersonSelect({ id, label, value, onChange, managersOnly, defaultId, hint, allowNone }: {
  id: string; label: string; value: string; onChange: (id: string) => void; managersOnly?: boolean; defaultId?: string | null; hint?: string; allowNone?: string;
}) {
  const people = useEmployees({ status: 'ACTIVE' });
  const me = useCurrentUser();
  const list = (people.data ?? []).filter((p) => !managersOnly || isManagerTitle(p.jobTitle));
  useEffect(() => {
    if (value || allowNone || !list.length) return;
    const fallback = list.find((p) => p.id === defaultId) ?? list.find((p) => me.data && p.firstName === me.data.firstName && p.lastName === me.data.lastName) ?? list[0];
    if (fallback) onChange(fallback.id);
  }, [value, list.length, defaultId, me.data, allowNone]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Field label={label} htmlFor={id} hint={hint ?? (managersOnly ? 'Managers and the owner only' : undefined)}>
      <SelectInput id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {allowNone !== undefined && <option value="">{allowNone}</option>}
        {list.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.jobTitle}</option>)}
      </SelectInput>
    </Field>
  );
}

export const RUN_META: Record<RunStatus, { label: string; tone: BadgeTone; icon: LucideIcon }> = {
  OPEN: { label: 'Open', tone: 'info', icon: Circle },
  COMPLETED: { label: 'Completed', tone: 'good', icon: CheckCircle2 },
  MISSED: { label: 'Missed', tone: 'critical', icon: AlertTriangle },
};
export function RunStatusBadge({ status }: { status: RunStatus }) {
  const m = RUN_META[status];
  const Icon = m.icon;
  return <Badge tone={m.tone}><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

const SEVERITY: Record<IncidentSeverity, { tone: BadgeTone; icon: LucideIcon }> = {
  LOW: { tone: 'info', icon: Info }, MEDIUM: { tone: 'warning', icon: Clock }, HIGH: { tone: 'serious', icon: AlertTriangle }, CRITICAL: { tone: 'critical', icon: AlertOctagon },
};
export function SeverityTag({ severity }: { severity: IncidentSeverity }) {
  const m = SEVERITY[severity];
  const Icon = m.icon;
  return <Badge tone={m.tone}><Icon className="size-3" aria-hidden />{humanize(severity)}</Badge>;
}

const INCIDENT_STATUS: Record<IncidentStatus, BadgeTone> = { OPEN: 'info', INVESTIGATING: 'warning', ACTION_REQUIRED: 'serious', CLOSED: 'good' };
export const IncidentStatusBadge = ({ status }: { status: IncidentStatus }) => <Badge tone={INCIDENT_STATUS[status]}>{humanize(status)}</Badge>;

const SOP_STATUS: Record<SopStatus, BadgeTone> = { DRAFT: 'neutral', IN_REVIEW: 'warning', APPROVED: 'good', ARCHIVED: 'neutral' };
export const SopStatusBadge = ({ status }: { status: SopStatus | string }) => <Badge tone={SOP_STATUS[status as SopStatus] ?? 'neutral'}>{humanize(status)}</Badge>;

const TASK_STATUS: Record<TaskStatus, BadgeTone> = { OPEN: 'info', IN_PROGRESS: 'accent', DONE: 'good', CANCELLED: 'neutral' };
export const TaskStatusBadge = ({ status }: { status: TaskStatus }) => <Badge tone={TASK_STATUS[status]}>{humanize(status)}</Badge>;

export const PRIORITY_TONE = { HIGH: 'critical', MEDIUM: 'warning', LOW: 'neutral' } as const;

export const INCIDENT_CATEGORY_LABELS: Record<string, string> = {
  INJURY: 'Injury', FOOD_SAFETY: 'Food safety', CUSTOMER: 'Customer', PROPERTY_DAMAGE: 'Property damage', EQUIPMENT: 'Equipment', SECURITY: 'Security', CASH_HANDLING: 'Cash handling', OTHER: 'Other',
};

const CHICAGO = 'America/Chicago';
export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: CHICAGO });
export const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: CHICAGO });
export const minuteLabel = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'a.m.' : 'p.m.'}`;
};

/** Who did it and when, e.g. "Amina Diallo · Nov 27, 7:42 PM". */
export function DoneBy({ person, at }: { person: { name: string } | null; at: string | null }) {
  if (!person) return <span className="text-ink-subtle">—</span>;
  return <span className="text-ink-muted">{person.name}{at && <span className="text-ink-subtle"> · {formatStamp(at)}</span>}</span>;
}

export const SopLink = ({ id, docNumber, title }: { id: string; docNumber: string; title?: string }) => (
  <Link to={`/operations/sops/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">
    <span className="tabular text-accent-strong">{docNumber}</span>{title && <span className="ml-1.5">{title}</span>}
  </Link>
);
export const IncidentLink = ({ id, number, title }: { id: string; number: string; title?: string }) => (
  <Link to={`/operations/incidents/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">
    <span className="tabular text-accent-strong">{number}</span>{title && <span className="ml-1.5">{title}</span>}
  </Link>
);

/** A labeled definition list row used on record pages. */
export function DefRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-3 border-b border-line pb-1.5 text-sm"><dt className="text-ink-muted">{label}</dt><dd className="text-right text-ink">{children}</dd></div>;
}

/** Audit trail of a record (status moves, approvals). */
export function History({ rows }: { rows: Array<{ at: string; summary: string }> }) {
  if (!rows.length) return <p className="text-sm text-ink-muted">No changes recorded in the app yet.</p>;
  return (
    <ol className="space-y-2 text-sm">
      {rows.map((h, i) => (
        <li key={i} className="flex gap-3"><span className="w-28 shrink-0 text-xs text-ink-subtle">{formatStamp(h.at)}</span><span className="text-ink">{h.summary}</span></li>
      ))}
    </ol>
  );
}
