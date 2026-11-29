import { BarChart3, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DataTable, type Column } from '@/components/data/DataTable';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { cn } from '@/utils/cn';

export interface LegendItem {
  label: string;
  color: string;
  /** Line series render a short stroke instead of a square. */
  shape?: 'square' | 'line';
}

interface ChartCardProps<T> {
  title: string;
  subtitle?: ReactNode;
  legend?: LegendItem[];
  /** Plot height in px, excluding header and legend. */
  height?: number;
  state: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  isEmpty?: boolean;
  emptyMessage?: string;
  /** The same data as a table: every chart has a non-visual reading path. */
  table: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; caption: string };
  className?: string;
  children: ReactNode;
}

/** Card wrapper for charts with loading, error, empty, legend and table-view handling. */
export function ChartCard<T>({ title, subtitle, legend, height = 240, state, isEmpty, emptyMessage, table, className, children }: ChartCardProps<T>) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const ready = !state.isPending && !state.isError && !isEmpty;

  return (
    <section className={cn('flex flex-col rounded-lg border border-line bg-surface', className)}>
      <header className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {ready && (
          <div className="flex shrink-0 rounded-md border border-line p-0.5" role="group" aria-label={`${title} view`}>
            {(['chart', 'table'] as const).map((v) => {
              const Icon = v === 'chart' ? BarChart3 : Table2;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  title={v === 'chart' ? 'Chart view' : 'Table view'}
                  className={cn('rounded p-1 text-ink-subtle hover:text-ink', view === v && 'bg-surface-muted text-ink')}
                >
                  <Icon className="size-3.5" aria-hidden />
                  <span className="sr-only">{v === 'chart' ? 'Chart view' : 'Table view'}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {ready && legend && legend.length > 1 && view === 'chart' && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-2 text-xs text-ink-muted">
          {legend.map((l) => (
            <li key={l.label} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={l.shape === 'line' ? 'h-0.5 w-3 rounded' : 'size-2.5 rounded-sm'}
                style={{ backgroundColor: l.color }}
              />
              {l.label}
            </li>
          ))}
        </ul>
      )}

      <div className="flex-1 px-2 pb-3 pt-2">
        {state.isPending ? (
          <div className="px-2" style={{ height }}>
            <Skeleton className="h-full w-full" />
          </div>
        ) : state.isError ? (
          <div className="px-2">
            <ErrorMessage error={state.error} onRetry={() => state.refetch()} />
          </div>
        ) : isEmpty ? (
          <EmptyState icon={BarChart3} title="No data for this period" message={emptyMessage} compact />
        ) : view === 'chart' ? (
          <div style={{ height }}>{children}</div>
        ) : (
          <div className="max-h-[320px] overflow-y-auto px-2" style={{ minHeight: height }}>
            <DataTable dense {...table} />
          </div>
        )}
      </div>
    </section>
  );
}
