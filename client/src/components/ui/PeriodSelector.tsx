import { CalendarDays } from 'lucide-react';
import type { PeriodOption } from '@/types';

interface PeriodSelectorProps {
  periods: PeriodOption[];
  value: string;
  onChange: (month: string) => void;
  /** Only offer months with activity on or after this month. */
  fromMonth?: string;
}

/** Accounting-period picker; open (unclosed) months are labeled as month-to-date. */
export function PeriodSelector({ periods, value, onChange, fromMonth }: PeriodSelectorProps) {
  const options = [...periods].filter((p) => !fromMonth || p.month >= fromMonth).reverse();
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Accounting period</span>
      <CalendarDays className="pointer-events-none absolute left-2.5 size-4 text-ink-subtle" aria-hidden />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 appearance-none rounded-md border border-line-strong bg-surface pl-8 pr-8 text-sm font-medium text-ink hover:border-ink-subtle focus:border-accent focus:outline-none"
      >
        {options.map((p) => (
          <option key={p.month} value={p.month}>
            {p.label}
            {p.closed ? '' : ' · month to date'}
          </option>
        ))}
      </select>
      <svg className="pointer-events-none absolute right-2.5 size-3 text-ink-subtle" viewBox="0 0 12 12" aria-hidden>
        <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </label>
  );
}
