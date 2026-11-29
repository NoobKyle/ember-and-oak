import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { formatDay } from '@/utils/format';
import type { Reconciliation } from '../types';

/** Stock subledger vs GL 1200, with the timing differences that explain the gap. */
export function ReconciliationCard({ r, className }: { r: Reconciliation; className?: string }) {
  return (
    <Card className={className} title={<span className="inline-flex items-center gap-1">Stock vs. general ledger <LearnTip topic="inventoryValuation" /></span>}
      description={r.cutover ? `Perpetual inventory since ${formatDay(r.cutover)}` : 'Perpetual inventory'}>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between"><dt className="text-ink-muted">Stock on hand (subledger)</dt><dd><Money cents={r.subledgerCents} /></dd></div>
        <div className="flex justify-between"><dt className="text-ink-muted">− Received, invoice not yet approved</dt><dd><Money cents={-r.receivedNotInvoicedCents} signed /></dd></div>
        {r.invoicedNotStockedCents !== 0 && <div className="flex justify-between"><dt className="text-ink-muted">+ Invoiced to inventory, not received into stock</dt><dd><Money cents={r.invoicedNotStockedCents} signed /></dd></div>}
        <div className="flex justify-between border-t border-line pt-1.5 font-medium"><dt>GL 1200 Inventory</dt><dd><Money cents={r.glCents} /></dd></div>
      </dl>
      <p className={`mt-3 flex items-center gap-1.5 text-xs font-medium ${r.ties ? 'text-good' : 'text-critical'}`}>
        {r.ties ? <CheckCircle2 className="size-3.5" aria-hidden /> : <AlertTriangle className="size-3.5" aria-hidden />}
        {r.ties ? 'Ties to the cent' : <>Unexplained difference <Money cents={r.unexplainedCents} /></>}
      </p>
      {r.pending.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-2 text-xs text-ink-muted">
          {r.pending.map((p, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span className="truncate"><Link to={`/vendors/orders/${p.poId}`} className="tabular text-accent-strong hover:underline">{p.poNumber}</Link> {p.description} ({p.quantity > 0 ? `${p.quantity} awaiting invoice` : `${-p.quantity} invoiced, not received`})</span>
              <Money cents={p.cents} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
