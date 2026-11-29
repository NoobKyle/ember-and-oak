import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { useEmployees } from '@/hooks/useHr';
import { useProcurementMutation } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import type { PoDetail } from '../types';

/** Goods receipt: quantities accepted and rejected per line, defaulting to everything still open. */
export function ReceiveDialog({ po, onClose }: { po: PoDetail; onClose: () => void }) {
  const today = useBusinessDate();
  const people = useEmployees({ status: 'ACTIVE' });
  const [receivedOn, setReceivedOn] = useState(today);
  const [receivedById, setReceivedById] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(() => Object.fromEntries(po.lines.map((l) => [l.id, { received: l.openQty, rejected: 0 }])));
  const run = useProcurementMutation(() => procurementService.receive(po.id, {
    receivedOn, receivedById: receivedById || null, notes: notes || null,
    lines: po.lines.map((l) => ({ poLineId: l.id, quantityReceived: qty[l.id]!.received, quantityRejected: qty[l.id]!.rejected })),
  }));
  const over = po.lines.some((l) => qty[l.id]!.received > l.openQty);
  return (
    <Dialog open onClose={onClose} size="lg" title={`Receive ${po.poNumber} · ${po.vendor.name}`} description="Count what arrived. Damaged or wrong items go in Rejected and are not accepted."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={over} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Record receipt</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Received on" htmlFor="gr-date"><TextInput id="gr-date" type="date" max={today} value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} /></Field>
        <Field label="Signed for by" htmlFor="gr-by"><SelectInput id="gr-by" value={receivedById} onChange={(e) => setReceivedById(e.target.value)}><option value="">—</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field>
        <Field label="Notes" htmlFor="gr-notes"><TextInput id="gr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. 2 cases crushed" /></Field>
      </div>
      <table className="mt-4 w-full text-sm">
        <thead><tr className="border-b border-line text-xs text-ink-muted"><th className="py-1.5 text-left font-medium">Item</th><th className="w-24 py-1.5 text-right font-medium">Open</th><th className="w-28 px-2 py-1.5 text-right font-medium">Received</th><th className="w-28 py-1.5 text-right font-medium">Rejected</th></tr></thead>
        <tbody>
          {po.lines.map((l) => (
            <tr key={l.id} className="border-b border-line">
              <td className="py-1.5">{l.description}<span className="block text-xs text-ink-muted">{l.quantity} {l.unit} ordered</span></td>
              <td className="py-1.5 text-right tabular">{l.openQty}</td>
              <td className="px-2 py-1.5"><TextInput aria-label={`${l.description} received`} type="number" min={0} max={l.openQty} className="text-right" invalid={qty[l.id]!.received > l.openQty} value={qty[l.id]!.received} onChange={(e) => setQty({ ...qty, [l.id]: { ...qty[l.id]!, received: Math.max(0, Math.round(Number(e.target.value))) } })} /></td>
              <td className="py-1.5"><TextInput aria-label={`${l.description} rejected`} type="number" min={0} className="text-right" value={qty[l.id]!.rejected} onChange={(e) => setQty({ ...qty, [l.id]: { ...qty[l.id]!, rejected: Math.max(0, Math.round(Number(e.target.value))) } })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {over && <p className="mt-2 text-xs text-critical">You can’t receive more than is still open on the PO.</p>}
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
