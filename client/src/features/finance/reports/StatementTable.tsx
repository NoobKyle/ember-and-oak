import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';
import { cn } from '@/utils/cn';

export interface StatementLine {
  key: string;
  label: ReactNode;
  amounts: number[];
  kind?: 'heading' | 'line' | 'subtotal' | 'total' | 'grand';
  indent?: boolean;
}

/** Financial-statement layout: labels left, aligned amount columns right, ruled subtotals. */
export function StatementTable({ columns, lines, caption }: { columns: string[]; lines: StatementLine[]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong text-xs text-ink-muted">
            <th className="px-4 py-2 text-left font-medium" />
            {columns.map((c) => <th key={c} className="whitespace-nowrap px-4 py-2 text-right font-medium">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const kind = l.kind ?? 'line';
            if (kind === 'heading') {
              return (
                <tr key={l.key}>
                  <th colSpan={columns.length + 1} scope="colgroup" className="px-4 pb-1 pt-4 text-left text-xs font-semibold uppercase tracking-wide text-ink-subtle">{l.label}</th>
                </tr>
              );
            }
            return (
              <tr key={l.key} className={cn(
                kind === 'subtotal' && 'border-t border-line font-medium',
                kind === 'total' && 'border-t border-line-strong font-semibold',
                kind === 'grand' && 'border-y-2 border-ink/70 font-semibold',
              )}>
                <td className={cn('px-4 py-1.5 text-ink', l.indent && 'pl-8', kind === 'line' && 'text-ink')}>{l.label}</td>
                {l.amounts.map((a, i) => (
                  <td key={i} className="px-4 py-1.5 text-right"><Money cents={a} strong={kind !== 'line'} /></td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
