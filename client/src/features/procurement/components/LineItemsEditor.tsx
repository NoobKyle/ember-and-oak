import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { useCatalog } from '@/hooks/useProcurement';

export interface EditableLine {
  itemId: string | null;
  description: string;
  unit: string;
  quantity: number;
  unitPriceCents: number;
}

export const blankLine = (): EditableLine => ({ itemId: null, description: '', unit: 'each', quantity: 1, unitPriceCents: 0 });

/** Quantity × price line grid with an optional vendor catalog picker. Integer cents throughout. */
export function LineItemsEditor({ vendorId, lines, onChange, priceLabel = 'Unit price' }: { vendorId?: string; lines: EditableLine[]; onChange: (lines: EditableLine[]) => void; priceLabel?: string }) {
  const catalog = useCatalog(vendorId || undefined);
  const set = (i: number, patch: Partial<EditableLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + l.quantity * l.unitPriceCents, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            <th className="py-1.5 pr-2 text-left font-medium">Item</th>
            <th className="w-20 px-2 py-1.5 text-right font-medium">Qty</th>
            <th className="w-20 px-2 py-1.5 text-left font-medium">Unit</th>
            <th className="w-32 px-2 py-1.5 text-right font-medium">{priceLabel}</th>
            <th className="w-28 px-2 py-1.5 text-right font-medium">Amount</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-line align-top">
              <td className="py-1.5 pr-2">
                {catalog.data && catalog.data.length > 0 && (
                  <SelectInput aria-label={`Line ${i + 1} catalog item`} className="mb-1" value={l.itemId ?? ''} onChange={(e) => {
                    const item = catalog.data!.find((c) => c.id === e.target.value);
                    set(i, item ? { itemId: item.id, description: item.name, unit: item.unit, unitPriceCents: item.unitPriceCents } : { itemId: null });
                  }}>
                    <option value="">Custom item…</option>
                    {catalog.data.map((c) => <option key={c.id} value={c.id}>{c.sku} · {c.name}</option>)}
                  </SelectInput>
                )}
                <TextInput aria-label={`Line ${i + 1} description`} placeholder="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
              </td>
              <td className="px-2 py-1.5"><TextInput aria-label={`Line ${i + 1} quantity`} type="number" min={1} className="text-right" value={l.quantity} onChange={(e) => set(i, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} /></td>
              <td className="px-2 py-1.5"><TextInput aria-label={`Line ${i + 1} unit`} value={l.unit} disabled={Boolean(l.itemId)} onChange={(e) => set(i, { unit: e.target.value })} /></td>
              <td className="px-2 py-1.5"><MoneyInput aria-label={`Line ${i + 1} ${priceLabel.toLowerCase()}`} value={l.unitPriceCents} onChange={(n) => set(i, { unitPriceCents: n })} /></td>
              <td className="px-2 py-2 text-right"><Money cents={l.quantity * l.unitPriceCents} /></td>
              <td className="py-1.5 text-right">
                <Button aria-label={`Remove line ${i + 1}`} className="h-8 px-2" icon={<Trash2 className="size-3.5" />} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, j) => j !== i))} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="py-2"><Button className="h-7 text-xs" icon={<Plus className="size-3.5" />} onClick={() => onChange([...lines, blankLine()])}>Add line</Button></td>
            <td className="px-2 py-2 text-right font-semibold"><Money cents={total} /></td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export const linesValid = (lines: EditableLine[]) => lines.length > 0 && lines.every((l) => l.description.trim().length >= 2 && l.quantity >= 1 && l.unitPriceCents > 0);
