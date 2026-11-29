import { AlertOctagon, AlertTriangle, CheckCircle2, Circle, Clock, Info } from 'lucide-react';
import type { ActionSeverity } from '@/types';
import { SEVERITY_META } from '@/utils/actionItems';
import { humanize } from '@/utils/format';
import { Badge, type BadgeTone } from './Badge';

/** Maps record statuses from the API to a tone. Unknown statuses render neutral. */
const STATUS_TONES: Record<string, BadgeTone> = {
  PAID: 'good', COMPLETED: 'good', REVIEWED: 'good', ACTIVE: 'good', IN_SERVICE: 'good',
  OPEN: 'info', SCHEDULED: 'info', UPCOMING: 'info', CLOSED: 'accent', MONTH_TO_MONTH: 'neutral',
  OVERDUE: 'critical', PENDING_RENEWAL: 'warning', UNDER_REPAIR: 'warning', LATE: 'warning',
  EXPIRED: 'neutral', INACTIVE: 'neutral', ARCHIVED: 'neutral', TERMINATED: 'neutral',
  DRAFT: 'neutral', POSTED: 'good', PARTIAL: 'warning', VOID: 'neutral', IN_PROGRESS: 'info',
  MATCHED: 'good', UNMATCHED: 'warning', IGNORED: 'neutral',
  ONBOARDING: 'accent', ON_LEAVE: 'warning', PENDING: 'warning', APPROVED: 'good', DENIED: 'neutral', CANCELLED: 'neutral', REJECTED: 'critical',
};

const STATUS_LABELS: Record<string, string> = {
  CLOSED: 'Awaiting review', PENDING_RENEWAL: 'Renewal pending', OPEN: 'Open', PARTIAL: 'Partially paid', IN_PROGRESS: 'In progress', ON_LEAVE: 'On leave',
};

/** Record status pill: color always paired with a text label. */
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{STATUS_LABELS[status] ?? humanize(status)}</Badge>;
}

const SEVERITY_ICONS = { critical: AlertOctagon, high: AlertTriangle, medium: Clock, low: Info };

/** Severity pill with icon + label, so priority never relies on color alone. */
export function SeverityBadge({ severity }: { severity: ActionSeverity }) {
  const Icon = SEVERITY_ICONS[severity];
  const meta = SEVERITY_META[severity];
  return (
    <Badge tone={meta.tone}>
      <Icon className="size-3" aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function StatusDot({ tone, label }: { tone: 'good' | 'warning' | 'critical' | 'neutral'; label: string }) {
  const Icon = tone === 'good' ? CheckCircle2 : tone === 'neutral' ? Circle : AlertTriangle;
  const color = { good: 'text-good', warning: 'text-warning', critical: 'text-critical', neutral: 'text-ink-subtle' }[tone];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
      <Icon className={`size-3.5 ${color}`} aria-hidden />
      {label}
    </span>
  );
}
