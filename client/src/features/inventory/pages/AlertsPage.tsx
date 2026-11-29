import { BellOff, CheckCircle2, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useInventoryAlerts, useInventoryMutation } from '@/hooks/useInventory';
import { inventoryService } from '@/services/inventoryService';
import { formatMoney } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { ALERT_META, AlertBadge, ItemLink, qty } from '../components/common';
import { ReviewDiscrepancyDialog } from '../components/StockDialogs';
import type { AlertType, InventoryAlert } from '../types';

const GROUPS: Array<{ type: AlertType; title: string; description: string }> = [
  { type: 'REORDER', title: 'Reorder now', description: 'At or below the reorder point with nothing (or not enough) on order. Select items to draft purchase orders.' },
  { type: 'EXPIRED', title: 'Expired on the shelf', description: 'Stock is assumed to be used oldest-first; these layers are past their date. Pull them and record an expired write-off.' },
  { type: 'DISCREPANCY', title: 'Count discrepancies', description: 'Counts that differed from the system by $25 or 5% or more. The adjustment has posted; note the cause to clear it.' },
  { type: 'UNUSUAL_CONSUMPTION', title: 'Unusual usage', description: 'Last week’s usage more than 1.5× (or under half) the eight-week average.' },
  { type: 'LOW_STOCK', title: 'Low, but already on order', description: 'At or below the reorder point; an approved order will cover it.' },
];

export function AlertsPage() {
  const q = useInventoryAlerts();
  const today = useBusinessDate();
  const [packs, setPacks] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState<InventoryAlert | null>(null);
  const reorder = useInventoryMutation(() => inventoryService.reorder({ orderDate: today, items: selected.map((id) => ({ itemId: id, packs: packs[id]! })) }));
  const toggle = (a: InventoryAlert) => {
    setPacks((p) => ({ ...p, [a.item.id]: p[a.item.id] ?? a.suggestedPacks ?? 1 }));
    setSelected(selected.includes(a.item.id) ? selected.filter((x) => x !== a.item.id) : [...selected, a.item.id]);
  };
  return (
    <>
      <PageHeader title="Inventory alerts" subtitle="Computed live from stock balances, open purchase orders and recent counts"
        actions={<Button variant="primary" icon={<ShoppingCart className="size-4" />} disabled={!selected.length} loading={reorder.isPending} onClick={async () => { await reorder.mutateAsync(undefined); setSelected([]); }}>Create purchase orders ({selected.length})</Button>} />
      <MutationError error={reorder.error} />
      {reorder.data && (
        <Card className="mb-4">
          <p className="flex items-center gap-1.5 text-sm font-medium text-good"><CheckCircle2 className="size-4" aria-hidden />Draft purchase orders created. Submit them for approval in Procurement.</p>
          <ul className="mt-2 space-y-1 text-sm">{reorder.data.orders.map((o) => <li key={o.id}><Link className="tabular font-medium text-accent-strong hover:underline" to={`/vendors/orders/${o.id}`}>{o.poNumber}</Link> {o.vendor} · {o.lines} line{o.lines === 1 ? '' : 's'} · {formatMoney(o.totalCents)}</li>)}</ul>
        </Card>
      )}
      <QueryState query={q} loading={<Spinner />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={BellOff} title="No inventory alerts" message="Stock levels, dates and counts all look normal." />}>
        {(alerts) => (
          <div className="space-y-5">
            {GROUPS.map((g) => {
              const list = alerts.filter((a) => a.type === g.type);
              if (!list.length) return null;
              return (
                <Card key={g.type} flush title={<span className="inline-flex items-center gap-1">{g.title} <span className="text-ink-muted">({list.length})</span>{g.type === 'UNUSUAL_CONSUMPTION' && <LearnTip topic="cogs" />}</span>} description={g.description}>
                  <ul className="divide-y divide-line">
                    {list.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        {g.type === 'REORDER' && (
                          <input type="checkbox" className="accent-accent" aria-label={`Select ${a.item.name}`} checked={selected.includes(a.item.id)} disabled={!a.item.vendor} onChange={() => toggle(a)} />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2"><AlertBadge type={a.type} severity={a.severity} /><ItemLink id={a.item.id} name={a.item.name} sku={a.item.sku} /></span>
                          <span className="mt-0.5 block text-xs text-ink-muted">{a.detail}</span>
                        </span>
                        {g.type === 'REORDER' && selected.includes(a.item.id) && (
                          <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                            <TextInput aria-label={`${a.item.name} packs`} type="number" min={1} className="h-8 w-20 text-right" value={packs[a.item.id] ?? 1} onChange={(e) => setPacks({ ...packs, [a.item.id]: Math.max(1, Math.round(Number(e.target.value))) })} />
                            {a.item.purchaseUnit}s = {qty((packs[a.item.id] ?? 1) * a.item.packSize)} {a.item.unit} from {a.item.vendor?.name}
                          </span>
                        )}
                        {a.valueCents !== null && g.type !== 'REORDER' && <Money cents={a.valueCents} signed={g.type !== 'EXPIRED'} />}
                        {g.type === 'DISCREPANCY' && a.movementId && <Button className="h-7 text-xs" onClick={() => setReviewing(a)}>Review</Button>}
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        )}
      </QueryState>
      {reviewing && <ReviewDiscrepancyDialog movementId={reviewing.movementId!} title={`${ALERT_META.DISCREPANCY.label}: ${reviewing.title}`} onClose={() => setReviewing(null)} />}
    </>
  );
}
