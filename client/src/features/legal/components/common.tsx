import { AlertOctagon, AlertTriangle, CalendarClock, CheckCircle2, Clock, Scale } from 'lucide-react';
import { LEGAL_DISCLAIMER } from '@ember/shared';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { LearnTip } from '@/components/ui/LearnTip';
import { TabNav } from '@/components/ui/Navigation';
import { humanize } from '@/utils/format';
import type { CalendarSource, Stage } from '../types';

export const LEGAL_TABS = [
  { to: '/legal', label: 'Overview', end: true },
  { to: '/legal/calendar', label: 'Compliance calendar' },
  { to: '/legal/corporate', label: 'Corporate records' },
  { to: '/legal/regulatory', label: 'Permits & regulatory' },
  { to: '/legal/inspections', label: 'Inspections' },
  { to: '/legal/contracts', label: 'Contracts' },
  { to: '/legal/insurance', label: 'Insurance' },
];

export function LegalTabs() {
  return <div className="print:hidden"><TabNav items={LEGAL_TABS} label="Legal and compliance sections" /></div>;
}

/** Shown on every Legal page: the records are fictional and real requirements must be verified. */
export function Disclaimer() {
  return (
    <p role="note" className="mb-4 flex items-start gap-2 rounded-md border border-line bg-surface-muted px-3 py-2 text-xs text-ink-muted">
      <Scale className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{LEGAL_DISCLAIMER} <LearnTip topic="disclaimer" /></span>
    </p>
  );
}

const STAGE: Record<Stage, { label: string; tone: BadgeTone; icon: typeof Clock }> = {
  NONE: { label: 'Scheduled', tone: 'neutral', icon: CalendarClock },
  UPCOMING: { label: 'Upcoming', tone: 'info', icon: CalendarClock },
  DUE_SOON: { label: 'Due soon', tone: 'warning', icon: Clock },
  DUE_TODAY: { label: 'Due today', tone: 'serious', icon: AlertTriangle },
  OVERDUE: { label: 'Overdue', tone: 'critical', icon: AlertOctagon },
  DONE: { label: 'Done', tone: 'good', icon: CheckCircle2 },
};
export function StageBadge({ stage }: { stage: Stage }) {
  const m = STAGE[stage];
  const Icon = m.icon;
  return <Badge tone={m.tone}><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

export const SOURCE_LABELS: Record<CalendarSource, string> = {
  FILING: 'Filing', LEGAL_RECORD: 'Permit / license', INSURANCE: 'Insurance', CONTRACT: 'Contract', INSPECTION: 'Inspection', MAINTENANCE: 'Equipment inspection', SOP_REVIEW: 'SOP review',
};

const TYPE_LABELS: Record<string, string> = {
  LLC_FORMATION: 'LLC formation', OPERATING_AGREEMENT: 'Operating agreement', OWNERSHIP: 'Ownership', EIN: 'EIN', ASSUMED_NAME: 'Assumed name', COMMERCIAL_LEASE: 'Commercial lease',
  SALES_TAX_PERMIT: 'Sales tax permit', FOOD_ESTABLISHMENT: 'Food establishment permit', CERTIFICATE_OF_OCCUPANCY: 'Certificate of occupancy', SIGN_PERMIT: 'Sign permit',
  FOOD_MANAGER_CERT: 'Certified food manager', FOOD_HANDLER: 'Food handler card', TWC_ACCOUNT: 'State unemployment (TWC)', FEDERAL_PAYROLL: 'Federal payroll tax',
  NEW_HIRE_REPORTING: 'New hire reporting', I9_W4: 'I-9 / W-4', LABOR_POSTERS: 'Labor law posters', WORKERS_COMP_NOTICE: 'Workers’ comp notice',
  FRANCHISE_TAX: 'Franchise tax', SALES_TAX_FILINGS: 'Sales tax filings', INCOME_TAX: 'Income tax',
};
export const recordTypeLabel = (t: string) => TYPE_LABELS[t] ?? humanize(t);

export const KIND_LABELS: Record<string, string> = { CORPORATE: 'Corporate', PERMIT: 'Permits', LICENSE: 'Licenses & certifications', EMPLOYER: 'Employer records', TAX: 'Tax' };

const RECORD_STATUS: Record<string, BadgeTone> = { ACTIVE: 'good', PENDING: 'warning', EXPIRED: 'critical', SUPERSEDED: 'neutral', EXPIRING: 'warning', PENDING_RENEWAL: 'warning', RENEWED: 'neutral', MONTH_TO_MONTH: 'info' };
export const RecordStatusBadge = ({ status }: { status: string }) => <Badge tone={RECORD_STATUS[status] ?? 'neutral'}>{status === 'EXPIRING' ? 'Expiring' : humanize(status)}</Badge>;

/** "in 34 days" / "12 days ago" / "today". */
export function relDays(days: number) {
  if (days === 0) return 'today';
  return days > 0 ? `in ${days} day${days === 1 ? '' : 's'}` : `${-days} day${days === -1 ? '' : 's'} ago`;
}
