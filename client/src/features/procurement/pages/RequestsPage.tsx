import { ClipboardList, FilePlus2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useEmployees } from '@/hooks/useHr';
import { useProcurementMutation, usePurchaseRequests, useVendors } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { formatDay } from '@/utils/format';
import { MutationError } from '@/features/finance/components/common';
import { blankLine, LineItemsEditor, linesValid, type EditableLine } from '../components/LineItemsEditor';
import { PoLink, VendorLink } from '../components/common';
import type { PurchaseRequest } from '../types';

export function RequestsPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<'SUBMITTED' | 'APPROVED' | 'all'>('SUBMITTED');
  const q = usePurchaseRequests({ status: filter === 'all' ? undefined : filter });
  const [reviewing, setReviewing] = useState<PurchaseRequest | null>(null);
  const creating = params.get('new') === '1';
  const navigate = useNavigate();
  const convert = useProcurementMutation((id: string) => procurementService.convertRequest(id));

  return (
    <>
      <PageHeader title="Purchase requests" subtitle="Step 1–3: someone asks, the owner reviews, an approved request becomes a purchase order"
        actions={<Button variant="primary" icon={<FilePlus2 className="size-4" />} onClick={() => setParams({ new: '1' })}>New request</Button>} />
      <div className="mb-4"><LearnPanel topic="purchaseOrders">A request is a proposal (“we need this”), not yet a commitment. The purchase order made from it is what the vendor receives.</LearnPanel></div>
      <MutationError error={convert.error} />
      <Card flush>
        <div className="border-b border-line px-4 py-2.5">
          <Segmented label="Filter" value={filter} onChange={setFilter} options={[{ value: 'SUBMITTED', label: 'To review' }, { value: 'APPROVED', label: 'Approved' }, { value: 'all', label: 'All' }]} />
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ClipboardList} compact title="No requests here" />}>
          {(rows) => (
            <DataTable caption="Purchase requests" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Request', cell: (r) => <span><span className="tabular font-medium text-ink">{r.requestNumber}</span><span className="block text-xs text-ink-muted">{formatDay(r.requestedOn, 'short')} · {r.requestedBy.name}</span></span> },
              { key: 'w', header: 'What and why', cell: (r) => <span><span className="block text-ink">{r.lines.map((l) => `${l.quantity} × ${l.description}`).join(', ')}</span><span className="block max-w-md text-xs text-ink-muted">{r.justification}</span>{r.reviewNote && <span className="block text-xs text-ink">Review: {r.reviewNote}</span>}</span> },
              { key: 'v', header: 'Vendor', cell: (r) => (r.vendor ? <VendorLink {...r.vendor} /> : <span className="text-ink-subtle">Not chosen</span>) },
              { key: 'b', header: 'Needed by', cell: (r) => (r.neededBy ? formatDay(r.neededBy, 'short') : '—') },
              { key: 'e', header: 'Estimate', numeric: true, cell: (r) => <Money cents={r.estimatedCents} /> },
              { key: 's', header: 'Status', cell: (r) => (r.purchaseOrder ? <span className="inline-flex items-center gap-1"><StatusBadge status={r.status} /><PoLink {...r.purchaseOrder} /></span> : <StatusBadge status={r.status} />) },
              { key: 'a', header: '', cell: (r) => (
                r.status === 'SUBMITTED' ? <Button className="h-7 text-xs" onClick={() => setReviewing(r)}>Review</Button>
                  : r.status === 'APPROVED' ? <Button className="h-7 text-xs" variant="primary" loading={convert.isPending} onClick={async () => { const po = await convert.mutateAsync(r.id); navigate(`/vendors/orders/${po.id}`); }}>Create PO</Button>
                    : null
              ) },
            ]} />
          )}
        </QueryState>
      </Card>
      {reviewing && <ReviewDialog request={reviewing} onClose={() => setReviewing(null)} />}
      {creating && <NewRequestDialog onClose={() => setParams({})} />}
    </>
  );
}

function ReviewDialog({ request: r, onClose }: { request: PurchaseRequest; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = useProcurementMutation((decision: 'APPROVED' | 'REJECTED') => procurementService.reviewRequest(r.id, decision, note || undefined));
  return (
    <Dialog open onClose={onClose} title={`Review ${r.requestNumber}`} description={`${r.requestedBy.name} (${r.requestedBy.jobTitle}) · ${r.neededBy ? `needed by ${formatDay(r.neededBy)}` : 'no deadline'}`}
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={note.trim().length < 3} loading={run.isPending} onClick={async () => { await run.mutateAsync('REJECTED'); onClose(); }}>Reject</Button>
        <Button variant="primary" loading={run.isPending} onClick={async () => { await run.mutateAsync('APPROVED'); onClose(); }}>Approve</Button>
      </>}>
      <p className="text-sm text-ink">{r.justification}</p>
      <ul className="mt-3 space-y-1 text-sm">
        {r.lines.map((l) => <li key={l.id} className="flex justify-between gap-2"><span>{l.quantity} × {l.description}</span><Money cents={l.quantity * l.estUnitCents} /></li>)}
        <li className="flex justify-between border-t border-line pt-1 font-semibold"><span>Estimated total</span><Money cents={r.estimatedCents} /></li>
      </ul>
      <Field label="Note to requester (required to reject)" className="mt-3" htmlFor="rv-note"><TextInput id="rv-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function NewRequestDialog({ onClose }: { onClose: () => void }) {
  const vendors = useVendors({ status: 'ACTIVE' });
  const people = useEmployees({ status: 'ACTIVE' });
  const [vendorId, setVendorId] = useState('');
  const [requestedById, setRequestedById] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [justification, setJustification] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([blankLine()]);
  const run = useProcurementMutation(() => procurementService.createRequest({
    vendorId: vendorId || null, requestedById: requestedById || undefined, neededBy: neededBy || null, justification,
    lines: lines.map((l) => ({ itemId: l.itemId, description: l.description, quantity: l.quantity, estUnitCents: l.unitPriceCents })),
  }));
  return (
    <Dialog open onClose={onClose} size="lg" title="New purchase request"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!linesValid(lines) || justification.trim().length < 5} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Submit request</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Requested by" htmlFor="pr-by"><SelectInput id="pr-by" value={requestedById} onChange={(e) => setRequestedById(e.target.value)}><option value="">Me (owner)</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field>
        <Field label="Suggested vendor" htmlFor="pr-vendor"><SelectInput id="pr-vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)}><option value="">Not sure</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</SelectInput></Field>
        <Field label="Needed by" htmlFor="pr-needed"><TextInput id="pr-needed" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} /></Field>
        <Field label="Why is this needed?" className="sm:col-span-3" htmlFor="pr-why"><TextArea id="pr-why" rows={2} value={justification} onChange={(e) => setJustification(e.target.value)} /></Field>
      </div>
      <div className="mt-4"><LineItemsEditor vendorId={vendorId} lines={lines} onChange={setLines} priceLabel="Est. price" /></div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
