import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/utils/cn';
import type { Delta } from '@/utils/format';
import { Skeleton } from './Feedback';

interface KpiCardProps {
  label: string;
  value: string;
  icon?: LucideIcon;
  delta?: Delta | null;
  /** Context for the delta, e.g. "vs Sep". */
  deltaLabel?: string;
  /** Secondary line under the value (status, breakdown). */
  footnote?: ReactNode;
  href?: string;
  size?: 'md' | 'sm';
}

const DELTA_STYLES = { good: 'text-good', bad: 'text-critical', neutral: 'text-ink-muted' };
const DELTA_ICONS = { up: ArrowUpRight, down: ArrowDownRight, flat: ArrowRight };

/** A labeled metric with optional change vs prior period. */
export function KpiCard({ label, value, icon: Icon, delta, deltaLabel, footnote, href, size = 'md' }: KpiCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-ink-muted">{label}</p>
        {Icon && <Icon className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />}
      </div>
      <p className={cn('mt-1.5 font-semibold tracking-tight text-ink', size === 'md' ? 'text-2xl' : 'text-lg')}>{value}</p>
      {(delta || footnote) && (
        <div className="mt-1 flex min-h-4 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {delta && <DeltaText delta={delta} label={deltaLabel} />}
          {footnote && <span className="text-ink-muted">{footnote}</span>}
        </div>
      )}
    </>
  );

  const className = 'block rounded-lg border border-line bg-surface px-4 py-3';
  return href ? (
    <Link to={href} className={cn(className, 'transition-colors hover:border-line-strong hover:bg-surface-muted')}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function DeltaText({ delta, label }: { delta: Delta; label?: string }) {
  const Icon = DELTA_ICONS[delta.direction];
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-medium', DELTA_STYLES[delta.tone])}>
      <Icon className="size-3.5" aria-hidden />
      {delta.label}
      {label && <span className="ml-0.5 font-normal text-ink-subtle">{label}</span>}
    </span>
  );
}

export function KpiCardSkeleton({ size = 'md' }: { size?: 'md' | 'sm' }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <Skeleton className="h-3 w-20" />
      <Skeleton className={cn('mt-2.5', size === 'md' ? 'h-6 w-28' : 'h-5 w-16')} />
      <Skeleton className="mt-2 h-3 w-24" />
    </div>
  );
}
