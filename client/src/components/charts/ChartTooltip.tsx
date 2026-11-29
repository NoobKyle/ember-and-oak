import type { ReactNode } from 'react';

export interface TooltipRow {
  label: string;
  value: string;
  color?: string;
  emphasis?: boolean;
}

/** Tooltip body: text stays in ink colors; a swatch carries series identity. */
export function ChartTooltip({ title, rows, note }: { title: string; rows: TooltipRow[]; note?: ReactNode }) {
  return (
    <div className="min-w-44 rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-sm">
      <p className="mb-1.5 font-semibold text-ink">{title}</p>
      <dl className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <dt className="inline-flex items-center gap-1.5 text-ink-muted">
              {r.color && <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: r.color }} />}
              {r.label}
            </dt>
            <dd className={r.emphasis ? 'tabular font-semibold text-ink' : 'tabular text-ink'}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-1.5 border-t border-line pt-1.5 text-ink-subtle">{note}</p>}
    </div>
  );
}
