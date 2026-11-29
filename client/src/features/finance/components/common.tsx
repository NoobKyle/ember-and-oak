import { CalendarCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Money } from '@/components/ui/Money';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';

/** The business date (books complete through); falls back to today while loading. */
export function useBusinessDate(): string {
  const { data } = useCurrentUser();
  return data?.businessDate ?? new Date().toISOString().slice(0, 10);
}

/** Inline error/conflict banner for mutation failures (409 business-rule messages read well here). */
export function MutationError({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : 'Something went wrong';
  const details = (error as { details?: unknown })?.details;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-critical-soft px-3 py-2 text-sm text-critical">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p>{message}</p>
        {Array.isArray(details) && details.length > 0 && (
          <ul className="mt-1 list-disc pl-4 text-xs">
            {details.slice(0, 5).map((d, i) => (
              <li key={i}>{typeof d === 'object' && d && 'message' in d ? String((d as { message: string }).message) : JSON.stringify(d)}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function EntryLink({ id, number }: { id: string; number: string }) {
  return <Link to={`/finance/journal/${id}`} className="tabular font-medium text-accent-strong hover:underline">{number}</Link>;
}

export function DueText({ dueDate, isOverdue, daysPastDue }: { dueDate: string; isOverdue: boolean; daysPastDue: number }) {
  return (
    <span className={cn('whitespace-nowrap', isOverdue ? 'font-medium text-critical' : 'text-ink')}>
      {formatDay(dueDate)}
      {isOverdue && <span className="block text-[11px]">{daysPastDue} day{daysPastDue === 1 ? '' : 's'} overdue</span>}
    </span>
  );
}

/** Totals bar showing debits, credits and the difference, used by entry editors and detail views. */
export function BalanceBar({ debits, credits }: { debits: number; credits: number }) {
  const diff = debits - credits;
  return (
    <div className={cn('flex flex-wrap items-center justify-end gap-x-6 gap-y-1 rounded-md px-3 py-2 text-sm', diff === 0 ? 'bg-good-soft' : 'bg-warning-soft')}>
      <span className="text-ink-muted">Debits <Money cents={debits} strong className="ml-1 text-ink" /></span>
      <span className="text-ink-muted">Credits <Money cents={credits} strong className="ml-1 text-ink" /></span>
      <span className={cn('inline-flex items-center gap-1 font-medium', diff === 0 ? 'text-good' : 'text-warning')}>
        {diff === 0 ? <CalendarCheck className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
        {diff === 0 ? 'Balanced' : <>Out of balance by <Money cents={Math.abs(diff)} /></>}
      </span>
    </div>
  );
}

export function SummaryStat({ label, children, tone }: { label: ReactNode; children: ReactNode; tone?: 'critical' | 'good' }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className={cn('mt-0.5 text-lg font-semibold tracking-tight', tone === 'critical' ? 'text-critical' : tone === 'good' ? 'text-good' : 'text-ink')}>{children}</dd>
    </div>
  );
}
