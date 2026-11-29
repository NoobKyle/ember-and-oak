import { AlertTriangle, Check, CheckCircle2, Copy, FileQuestion, Hash, Scale, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { TabNav } from '@/components/ui/Navigation';
import { cn } from '@/utils/cn';
import { humanize } from '@/utils/format';
import type { IssueType, MatchStatus, PoStatus } from '../types';

export const PROCUREMENT_TABS = [
  { to: '/vendors', label: 'Overview', end: true },
  { to: '/vendors/directory', label: 'Vendors' },
  { to: '/vendors/requests', label: 'Requests' },
  { to: '/vendors/orders', label: 'Purchase orders' },
  { to: '/vendors/receiving', label: 'Receiving' },
  { to: '/vendors/invoices', label: 'Invoices' },
  { to: '/vendors/payments', label: 'Payments' },
  { to: '/vendors/performance', label: 'Performance' },
];

export function ProcurementTabs() {
  return <div className="print:hidden"><TabNav items={PROCUREMENT_TABS} label="Procurement sections" /></div>;
}

const PO_META: Record<PoStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUBMITTED: { label: 'Awaiting approval', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'info' },
  ORDERED: { label: 'Ordered', tone: 'accent' },
  PARTIALLY_RECEIVED: { label: 'Partially received', tone: 'warning' },
  RECEIVED: { label: 'Received', tone: 'good' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export function PoStatusBadge({ status, late }: { status: PoStatus; late?: boolean }) {
  const m = PO_META[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={m.tone}>{m.label}</Badge>
      {late && <Badge tone="critical"><AlertTriangle className="size-3" aria-hidden />Late</Badge>}
    </span>
  );
}

const MATCH_META: Record<MatchStatus, { label: string; tone: BadgeTone; icon: typeof Check }> = {
  MATCHED: { label: 'Matched', tone: 'good', icon: CheckCircle2 },
  EXCEPTION: { label: 'On hold', tone: 'critical', icon: AlertTriangle },
  OVERRIDDEN: { label: 'Accepted with note', tone: 'warning', icon: ShieldCheck },
  NOT_REQUIRED: { label: 'No PO needed', tone: 'neutral', icon: Check },
};

/** Three-way match result, always with an icon and a text label. */
export function MatchBadge({ status }: { status: MatchStatus }) {
  const m = MATCH_META[status];
  const Icon = m.icon;
  return <Badge tone={m.tone}><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

export const ISSUE_META: Record<IssueType, { label: string; icon: typeof Check }> = {
  PRICE: { label: 'Price', icon: Scale },
  QUANTITY: { label: 'Quantity', icon: Hash },
  DUPLICATE: { label: 'Duplicate', icon: Copy },
  MISSING_PO: { label: 'No PO', icon: FileQuestion },
};

export function IssueBadge({ type }: { type: IssueType }) {
  const m = ISSUE_META[type];
  const Icon = m.icon;
  return <Badge tone="serious"><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

export function VendorLink({ id, name }: { id: string; name: string }) {
  return <Link to={`/vendors/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{name}</Link>;
}

export function PoLink({ id, poNumber }: { id: string; poNumber: string }) {
  return <Link to={`/vendors/orders/${id}`} className="tabular font-medium text-accent-strong hover:underline">{poNumber}</Link>;
}

export function InvoiceLink({ id, billNumber }: { id: string; billNumber: string }) {
  return <Link to={`/vendors/invoices/${id}`} className="tabular font-medium text-accent-strong hover:underline">{billNumber}</Link>;
}

export const termsLabel = (t: string) => ({ NET_7: 'Net 7', NET_15: 'Net 15', NET_30: 'Net 30', NET_45: 'Net 45', DUE_ON_RECEIPT: 'Due on receipt', COD: 'COD', AUTOPAY: 'Autopay' }[t] ?? humanize(t));
export const categoryLabel = (c: string) => humanize(c).replace(/\bpos\b/i, 'POS');

/** The ten-step purchase-to-pay path; the PO stepper shows where an order is. */
const STEPS: Array<{ key: string; label: string; done: (s: PoStatus) => boolean }> = [
  { key: 'draft', label: 'Draft', done: () => true },
  { key: 'submitted', label: 'Submitted', done: (s) => s !== 'DRAFT' },
  { key: 'approved', label: 'Approved', done: (s) => ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(s) },
  { key: 'ordered', label: 'Ordered', done: (s) => ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(s) },
  { key: 'received', label: 'Received', done: (s) => s === 'RECEIVED' },
];

export function PoStepper({ status, invoiced, paid }: { status: PoStatus; invoiced: boolean; paid: boolean }) {
  if (status === 'CANCELLED') return <Badge tone="neutral">Cancelled</Badge>;
  const steps = [...STEPS.map((s) => ({ label: s.label, done: s.done(status) })), { label: 'Invoiced', done: invoiced }, { label: 'Paid', done: paid }];
  const current = steps.findIndex((s) => !s.done);
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs" aria-label="Order progress">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1">
          <span className={cn('grid size-5 place-items-center rounded-full text-[10px] font-semibold',
            s.done ? 'bg-good text-white' : i === current ? 'bg-accent text-white' : 'bg-surface-muted text-ink-subtle ring-1 ring-line')}>
            {s.done ? <Check className="size-3" aria-hidden /> : i + 1}
          </span>
          <span className={cn(s.done || i === current ? 'text-ink' : 'text-ink-subtle', i === current && 'font-medium')}>
            {s.label}{s.done ? <span className="sr-only"> (done)</span> : i === current ? <span className="sr-only"> (current)</span> : null}
          </span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-4 bg-line" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}
