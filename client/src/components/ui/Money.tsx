import { formatCents } from '@ember/shared';
import { cn } from '@/utils/cn';

/**
 * Formatted money for tables and statements. Negatives use accounting
 * parentheses; `muted` dims zeros so the eye lands on real numbers.
 */
export function Money({ cents, decimals = true, className, signed, strong }: { cents: number; decimals?: boolean; className?: string; signed?: boolean; strong?: boolean }) {
  const abs = formatCents(Math.abs(cents), { decimals });
  const text = cents < 0 ? `(${abs})` : signed && cents > 0 ? `+${abs}` : abs;
  return <span className={cn('tabular whitespace-nowrap', cents === 0 && 'text-ink-subtle', strong && 'font-semibold', className)}>{text}</span>;
}
