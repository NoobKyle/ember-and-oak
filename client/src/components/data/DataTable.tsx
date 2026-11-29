import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface Column<T> {
  key: string;
  header: string;
  /** Renders the cell. Defaults to String(row[key]). */
  cell?: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Numeric columns use tabular figures so digits line up. */
  numeric?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption?: string;
  empty?: ReactNode;
  footer?: ReactNode;
  dense?: boolean;
}

/** Plain, accessible table with right-aligned tabular numerics. */
export function DataTable<T>({ columns, rows, rowKey, caption, empty, footer, dense }: DataTableProps<T>) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  const pad = dense ? 'px-3 py-1.5' : 'px-4 py-2';

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line bg-surface-muted">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(pad, 'whitespace-nowrap text-xs font-medium text-ink-muted', c.align === 'right' || c.numeric ? 'text-right' : 'text-left')}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-b border-line last:border-0 hover:bg-surface-muted/60">
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cn(pad, 'text-ink', (c.align === 'right' || c.numeric) && 'text-right', c.numeric && 'tabular whitespace-nowrap', c.className)}
                >
                  {c.cell ? c.cell(row) : String((row as Record<string, unknown>)[c.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot className="border-t border-line-strong font-medium">{footer}</tfoot>}
      </table>
    </div>
  );
}
