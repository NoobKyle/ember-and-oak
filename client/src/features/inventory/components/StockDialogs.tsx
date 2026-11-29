import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { useInventoryMutation, useLocations, useStockItems } from '@/hooks/useInventory';
import { inventoryService } from '@/services/inventoryService';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import type { ItemDetail, TxnType } from '../types';
import { qty, TXN_META, unitCost } from './common';

type ManualType = Exclude<TxnType, 'OPENING' | 'COST_ADJUSTMENT'>;
const TYPES: Array<{ value: ManualType; label: string; help: string }> = [
  { value: 'CONSUMPTION', label: 'Usage', help: 'Stock used in drinks and food. Posts Dr cost of goods sold / Cr Inventory at weighted average.' },
  { value: 'DAMAGE', label: 'Damaged', help: 'Broken, spilled or crushed stock. Posts to Inventory Shrinkage & Spoilage (5050).' },
  { value: 'EXPIRED', label: 'Expired', help: 'Past-date stock pulled from the shelf. Posts to Inventory Shrinkage & Spoilage (5050).' },
  { value: 'ADJUSTMENT', label: 'Adjustment', help: 'Correct a quantity (in or out) at the weighted average. Offsets to 5050.' },
  { value: 'TRANSFER', label: 'Transfer', help: 'Move stock between storage locations. No value changes and nothing posts.' },
  { value: 'RECEIPT', label: 'Receipt (no PO)', help: 'A small purchase paid on the spot. Supplier deliveries are received against their PO in Procurement.' },
];

interface Line { itemId: string; locationId: string; toLocationId: string; quantity: number; direction: 'IN' | 'OUT'; unitCostCents: number }
const blank = (itemId = '', locationId = ''): Line => ({ itemId, locationId, toLocationId: '', quantity: 1, direction: 'OUT', unitCostCents: 0 });

/** Records a manual stock transaction with one or more lines. */
export function TransactionDialog({ onClose, item, initialType = 'CONSUMPTION' }: { onClose: () => void; item?: ItemDetail; initialType?: ManualType }) {
  const today = useBusinessDate();
  const items = useStockItems({});
  const locations = useLocations();
  const [type, setType] = useState<ManualType>(initialType);
  const [date, setDate] = useState(today);
  const [memo, setMemo] = useState('');
  const [paidFrom, setPaidFrom] = useState<'CARD' | 'CASH'>('CARD');
  const [lines, setLines] = useState<Line[]>([blank(item?.id, item?.defaultLocationId)]);
  const meta = TYPES.find((t) => t.value === type)!;
  const itemById = new Map((items.data ?? []).map((i) => [i.id, i]));
  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const run = useInventoryMutation(() => inventoryService.record({
    type, date, memo, ...(type === 'RECEIPT' && { paidFrom }),
    lines: lines.map((l) => type === 'TRANSFER'
      ? { itemId: l.itemId, fromLocationId: l.locationId, toLocationId: l.toLocationId, quantity: l.quantity }
      : { itemId: l.itemId, locationId: l.locationId, quantity: l.quantity, ...(type === 'ADJUSTMENT' && { direction: l.direction }), ...(type === 'RECEIPT' && { unitCostCents: l.unitCostCents }) }),
  }));
  const incomplete = !memo.trim() || lines.some((l) => !l.itemId || !l.locationId || l.quantity < 1 || (type === 'TRANSFER' && !l.toLocationId) || (type === 'RECEIPT' && l.unitCostCents <= 0));
  const receiptTotal = lines.reduce((s, l) => s + l.quantity * l.unitCostCents, 0);

  return (
    <Dialog open onClose={onClose} size="lg" title="Record stock transaction" description={meta.help}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={incomplete} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Record {TXN_META[type].label.toLowerCase()}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Type" htmlFor="tx-type">
          <SelectInput id="tx-type" value={type} onChange={(e) => setType(e.target.value as ManualType)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</SelectInput>
        </Field>
        <Field label="Date" htmlFor="tx-date"><TextInput id="tx-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {type === 'RECEIPT' && (
          <Field label="Paid with" htmlFor="tx-paid"><SelectInput id="tx-paid" value={paidFrom} onChange={(e) => setPaidFrom(e.target.value as 'CARD' | 'CASH')}><option value="CARD">Business credit card</option><option value="CASH">Checking account</option></SelectInput></Field>
        )}
      </div>
      <Field className="mt-3" label="Note" htmlFor="tx-memo"><TextArea id="tx-memo" rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="What happened and why" /></Field>

      <div className="mt-4 space-y-2">
        {lines.map((l, i) => {
          const it = itemById.get(l.itemId);
          return (
            <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-md border border-line p-2 sm:grid-cols-12">
              <Field className="col-span-2 sm:col-span-4" label="Item" htmlFor={`tx-item-${i}`}>
                <SelectInput id={`tx-item-${i}`} value={l.itemId} onChange={(e) => { const next = itemById.get(e.target.value); set(i, { itemId: e.target.value, locationId: next?.location.id ?? '', unitCostCents: Math.round(next?.unitCostCents ?? 0) }); }}>
                  <option value="">Choose…</option>
                  {items.data?.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.sku})</option>)}
                </SelectInput>
              </Field>
              <Field className="sm:col-span-3" label={type === 'TRANSFER' ? 'From' : 'Location'} htmlFor={`tx-loc-${i}`}>
                <SelectInput id={`tx-loc-${i}`} value={l.locationId} onChange={(e) => set(i, { locationId: e.target.value })}>
                  <option value="">—</option>{locations.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </SelectInput>
              </Field>
              {type === 'TRANSFER' && (
                <Field className="sm:col-span-3" label="To" htmlFor={`tx-to-${i}`}>
                  <SelectInput id={`tx-to-${i}`} value={l.toLocationId} onChange={(e) => set(i, { toLocationId: e.target.value })}>
                    <option value="">—</option>{locations.data?.filter((x) => x.id !== l.locationId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </SelectInput>
                </Field>
              )}
              {type === 'ADJUSTMENT' && (
                <Field className="sm:col-span-2" label="Direction" htmlFor={`tx-dir-${i}`}>
                  <SelectInput id={`tx-dir-${i}`} value={l.direction} onChange={(e) => set(i, { direction: e.target.value as 'IN' | 'OUT' })}><option value="OUT">Remove</option><option value="IN">Add</option></SelectInput>
                </Field>
              )}
              <Field className="sm:col-span-2" label={`Qty${it ? ` (${it.unit})` : ''}`} htmlFor={`tx-qty-${i}`} hint={it && type !== 'RECEIPT' ? `${qty(it.onHand)} on hand` : undefined}>
                <TextInput id={`tx-qty-${i}`} type="number" min={1} className="text-right" value={l.quantity} onChange={(e) => set(i, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} />
              </Field>
              {type === 'RECEIPT' && (
                <Field className="sm:col-span-2" label="Unit cost" htmlFor={`tx-cost-${i}`} hint={it ? `avg ${unitCost(it.unitCostCents)}` : undefined}>
                  <MoneyInput id={`tx-cost-${i}`} value={l.unitCostCents} onChange={(v) => set(i, { unitCostCents: v })} />
                </Field>
              )}
              <div className="flex justify-end sm:col-span-1">
                {lines.length > 1 && <Button className="h-8 px-2" aria-label="Remove line" onClick={() => setLines(lines.filter((_, k) => k !== i))} icon={<Trash2 className="size-4" />}>{''}</Button>}
              </div>
            </div>
          );
        })}
        <div className="flex items-center justify-between">
          <Button className="h-8 text-xs" icon={<Plus className="size-3.5" />} onClick={() => setLines([...lines, blank()])}>Add line</Button>
          {type === 'RECEIPT' && <span className="text-sm text-ink-muted">Total <Money cents={receiptTotal} strong /></span>}
        </div>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

/** Physical count for one item: differences post as a count adjustment and show up for review. */
export function CountDialog({ item, onClose }: { item: ItemDetail; onClose: () => void }) {
  const today = useBusinessDate();
  const [date, setDate] = useState(today);
  const [memo, setMemo] = useState('Spot count');
  const [counts, setCounts] = useState(() => Object.fromEntries(item.balances.map((b) => [b.locationId, b.qty])));
  const run = useInventoryMutation(() => inventoryService.count({ date, memo, counts: item.balances.map((b) => ({ itemId: item.id, locationId: b.locationId, countedQty: counts[b.locationId] ?? 0 })) }));
  const diff = item.balances.reduce((s, b) => s + (counts[b.locationId] ?? 0) - b.qty, 0);
  return (
    <Dialog open onClose={onClose} title={`Count ${item.name}`} description="Enter what is physically on the shelf. Any difference becomes an adjustment at the weighted average (offset to 5050) and a discrepancy to review."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={run.isPending} disabled={!memo.trim()} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>{diff === 0 ? 'Confirm count' : `Record ${diff > 0 ? '+' : '−'}${qty(Math.abs(diff))} ${item.unit}`}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Count date" htmlFor="ct-date"><TextInput id="ct-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Note" htmlFor="ct-memo"><TextInput id="ct-memo" value={memo} onChange={(e) => setMemo(e.target.value)} /></Field>
      </div>
      <table className="mt-4 w-full text-sm">
        <thead><tr className="border-b border-line text-xs text-ink-muted"><th className="py-1.5 text-left font-medium">Location</th><th className="py-1.5 text-right font-medium">System</th><th className="w-32 py-1.5 text-right font-medium">Counted ({item.unit})</th></tr></thead>
        <tbody>
          {item.balances.map((b) => (
            <tr key={b.locationId} className="border-b border-line">
              <td className="py-1.5">{b.name}</td>
              <td className="py-1.5 text-right tabular">{qty(b.qty)}</td>
              <td className="py-1.5 pl-2"><TextInput aria-label={`Counted at ${b.name}`} type="number" min={0} className="text-right" value={counts[b.locationId] ?? 0} onChange={(e) => setCounts({ ...counts, [b.locationId]: Math.max(0, Math.round(Number(e.target.value))) })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

export function ReviewDiscrepancyDialog({ movementId, title, onClose }: { movementId: string; title: string; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = useInventoryMutation(() => inventoryService.review(movementId, note));
  return (
    <Dialog open onClose={onClose} size="sm" title="Review count discrepancy" description={title}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={note.trim().length < 3} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Mark reviewed</Button></>}>
      <Field label="What explains the difference?" htmlFor="rv-note"><TextArea id="rv-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. bag used for a training session and not logged" /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
