import { useMemo } from 'react';
import { cn } from '@/utils/cn';
import { inputClass } from './Fields';

export interface DateRange {
  from: string;
  to: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d, 12));

/** Presets relative to the business date (the last day with posted activity). */
export function rangePresets(today: string): Array<{ key: string; label: string; range: DateRange }> {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const mi = m - 1;
  const q = Math.floor(mi / 3);
  return [
    { key: 'mtd', label: 'Month to date', range: { from: iso(utc(y, mi, 1)), to: today } },
    { key: 'lastMonth', label: 'Last month', range: { from: iso(utc(y, mi - 1, 1)), to: iso(utc(y, mi, 0)) } },
    { key: 'qtd', label: 'Quarter to date', range: { from: iso(utc(y, q * 3, 1)), to: today } },
    { key: 'lastQuarter', label: 'Last quarter', range: { from: iso(utc(y, q * 3 - 3, 1)), to: iso(utc(y, q * 3, 0)) } },
    { key: 'ytd', label: 'Year to date', range: { from: `${y}-01-01`, to: today } },
    { key: 'lastYear', label: 'Last year', range: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` } },
  ];
}

interface Props {
  value: DateRange;
  onChange: (range: DateRange) => void;
  today: string;
  /** Single as-of date (balance sheet, trial balance) instead of a range. */
  single?: boolean;
}

export function DateRangePicker({ value, onChange, today, single }: Props) {
  const presets = useMemo(() => rangePresets(today), [today]);
  const active = presets.find((p) => (single ? p.range.to === value.to : p.range.from === value.from && p.range.to === value.to));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Date preset"
        value={active?.key ?? 'custom'}
        onChange={(e) => {
          const p = presets.find((x) => x.key === e.target.value);
          if (p) onChange(single ? { from: p.range.to, to: p.range.to } : p.range);
        }}
        className={cn(inputClass, 'h-8 w-auto pr-7')}
      >
        {presets
          .filter((p) => !single || ['mtd', 'lastMonth', 'lastQuarter', 'lastYear'].includes(p.key))
          .map((p) => (
            <option key={p.key} value={p.key}>{single ? asOfLabel(p.key) : p.label}</option>
          ))}
        <option value="custom">Custom</option>
      </select>
      {!single && (
        <input type="date" aria-label="From" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} className={cn(inputClass, 'h-8 w-auto')} />
      )}
      {!single && <span className="text-xs text-ink-subtle">to</span>}
      <input
        type="date"
        aria-label={single ? 'As of' : 'To'}
        value={value.to}
        min={single ? undefined : value.from}
        onChange={(e) => e.target.value && onChange(single ? { from: e.target.value, to: e.target.value } : { ...value, to: e.target.value })}
        className={cn(inputClass, 'h-8 w-auto')}
      />
    </div>
  );
}

function asOfLabel(key: string) {
  return { mtd: 'Today', lastMonth: 'End of last month', lastQuarter: 'End of last quarter', lastYear: 'End of last year' }[key] ?? key;
}
