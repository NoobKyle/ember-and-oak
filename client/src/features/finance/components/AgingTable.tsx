import { Download } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Money } from '@/components/ui/Money';
import { buildUrl } from '@/services/apiClient';
import { formatDay } from '@/utils/format';
import type { AgingReport } from '../types';
import { CheckCircle2 } from 'lucide-react';

/** Aging by counterparty: what is current vs. how far past due. */
export function AgingTable({ query, kind }: { query: { data: AgingReport | undefined; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; kind: 'ap' | 'ar' }) {
  return (
    <QueryState query={query} loading={<Spinner />}>
      {(aging) => (
        <Card flush
          title={`${kind === 'ap' ? 'Payables' : 'Receivables'} aging`}
          description={`As of ${formatDay(aging.asOf)} · days past due date`}
          action={<ButtonLink download to={buildUrl(`/finance/${kind === 'ap' ? 'bills' : 'invoices'}/aging`, { asOf: aging.asOf, format: 'csv' })} icon={<Download className="size-4" />}>CSV</ButtonLink>}
        >
          {aging.rows.length === 0 ? (
            <EmptyState icon={CheckCircle2} compact title="Nothing outstanding" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-muted text-xs text-ink-muted">
                    <th className="px-4 py-2 text-left font-medium">{kind === 'ap' ? 'Vendor' : 'Customer'}</th>
                    {aging.buckets.map((b) => <th key={b.key} className="px-4 py-2 text-right font-medium">{b.label}</th>)}
                    <th className="px-4 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {aging.rows.map((r) => (
                    <tr key={r.name} className="border-b border-line">
                      <td className="px-4 py-2 text-ink">{r.name}</td>
                      {aging.buckets.map((b) => (
                        <td key={b.key} className={`px-4 py-2 text-right ${b.key !== 'current' && r.buckets[b.key] > 0 ? 'text-critical' : ''}`}>
                          {r.buckets[b.key] ? <Money cents={r.buckets[b.key]} /> : <span className="text-ink-subtle">—</span>}
                        </td>
                      ))}
                      <td className="px-4 py-2 text-right"><Money cents={r.totalCents} strong /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line-strong font-semibold">
                    <td className="px-4 py-2">Total</td>
                    {aging.buckets.map((b) => <td key={b.key} className="px-4 py-2 text-right"><Money cents={aging.totals[b.key]} /></td>)}
                    <td className="px-4 py-2 text-right"><Money cents={aging.totalCents} strong /></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}
    </QueryState>
  );
}
