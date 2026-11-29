import { ArrowLeft, Ban, CheckCircle2, FileText, PackageCheck, Plus, Send, ShoppingCart, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useProcurementMutation, usePurchaseOrder, usePurchaseOrders, useVendors } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { addDays } from '@/utils/dates';
import { formatDay } from '@/utils/format';
import { EntryLink, MutationError, useBusinessDate } from '@/features/finance/components/common';
import { ReceiveDialog } from '../components/ReceiveDialog';
import { blankLine, LineItemsEditor, linesValid, type EditableLine } from '../components/LineItemsEditor';
import { InvoiceLink, MatchBadge, PoLink, PoStatusBadge, PoStepper, termsLabel, VendorLink } from '../components/common';
import type { PoDetail, PoSummary } from '../types';

// ── List ──────────────────────────────────────────────────────────────────

const FILTERS = [
  { value: 'OPEN', label: 'Open' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'SUBMITTED', label: 'To approve' },
  { value: 'RECEIVED', label: 'Received' }, { value: 'all', label: 'All' },
] as const;

function OrdersTable({ rows }: { rows: PoSummary[] }) {
  return (
    <DataTable caption="Purchase orders" rows={rows} rowKey={(r) => r.id} columns={[
      { key: 'n', header: 'PO', cell: (r) => <PoLink {...r} /> },
      { key: 'v', header: 'Vendor', cell: (r) => <VendorLink {...r.vendor} /> },
      { key: 'o', header: 'Ordered', cell: (r) => formatDay(r.orderDate) },
      { key: 'e', header: 'Expected', cell: (r) => <span className={r.isLate ? 'font-medium text-critical' : ''}>{formatDay(r.expectedDate)}{r.isLate && <span className="block text-[11px]">{r.daysLate} day{r.daysLate === 1 ? '' : 's'} late</span>}</span> },
      { key: 'r', header: 'Received', numeric: true, cell: (r) => (r.status === 'DRAFT' || r.status === 'SUBMITTED' || r.status === 'APPROVED' ? '—' : `${r.receivedPct}%`) },
      { key: 't', header: 'Total', numeric: true, cell: (r) => <Money cents={r.totalCents} /> },
      { key: 's', header: 'Status', cell: (r) => <PoStatusBadge status={r.status} late={r.isLate} /> },
    ]} />
  );
}

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? 'OPEN') as (typeof FILTERS)[number]['value'];
  const q = usePurchaseOrders({ status: status === 'all' ? undefined : status });
  return (
    <>
      <PageHeader title="Purchase orders" subtitle="What we committed to buy, from whom, at what price"
        actions={<ButtonLink to="/vendors/orders/new" variant="primary" icon={<Plus className="size-4" />}>New purchase order</ButtonLink>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Filter" value={status} onChange={(v) => setParams({ status: v }, { replace: true })} options={FILTERS.map((f) => ({ ...f }))} />
          <LearnTip topic="purchaseOrders" />
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ShoppingCart} compact title="No purchase orders here" />}>
          {(rows) => <OrdersTable rows={rows} />}
        </QueryState>
      </Card>
    </>
  );
}

export function ReceivingPage() {
  const q = usePurchaseOrders({ status: 'AWAITING' });
  const [receiving, setReceiving] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="Receiving" subtitle="Step 5: check deliveries against the purchase order and record what actually arrived" />
      <div className="mb-4"><LearnPanel topic="threeWayMatch">The goods receipt is the second leg of the three-way match. Record shortages and rejected items here so the invoice can be checked against them.</LearnPanel></div>
      <QueryState query={q} loading={<Skeleton className="h-40 w-full" />} isEmpty={(d) => d.length === 0} empty={<Card><EmptyState icon={PackageCheck} compact title="Nothing waiting to be received" /></Card>}>
        {(rows) => (
          <div className="grid gap-3 md:grid-cols-2">
            {rows.map((r) => (
              <Card key={r.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink"><PoLink {...r} /> · {r.vendor.name}</p>
                    <p className={`text-xs ${r.isLate ? 'font-medium text-critical' : 'text-ink-muted'}`}>Expected {formatDay(r.expectedDate)}{r.isLate ? ` · ${r.daysLate} day${r.daysLate === 1 ? '' : 's'} late` : ''}</p>
                    <p className="text-xs text-ink-muted">{r.lineCount} line{r.lineCount === 1 ? '' : 's'} · <Money cents={r.totalCents} /> · {r.receivedPct}% received</p>
                  </div>
                  <Button variant="primary" icon={<PackageCheck className="size-4" />} onClick={() => setReceiving(r.id)}>Receive</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryState>
      {receiving && <ReceiveLoader id={receiving} onClose={() => setReceiving(null)} />}
    </>
  );
}

function ReceiveLoader({ id, onClose }: { id: string; onClose: () => void }) {
  const q = usePurchaseOrder(id);
  return q.data ? <ReceiveDialog po={q.data} onClose={onClose} /> : null;
}

// ── Editor ────────────────────────────────────────────────────────────────

export function OrderEditorPage() {
  const { id } = useParams();
  const existing = usePurchaseOrder(id ?? '');
  if (id && existing.isPending) return <Card><Skeleton className="h-80 w-full" /></Card>;
  if (id && existing.isError) return <ErrorMessage error={existing.error} />;
  return <OrderEditor po={id ? existing.data : undefined} />;
}

function OrderEditor({ po }: { po?: PoDetail }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const today = useBusinessDate();
  const vendors = useVendors({ status: 'ACTIVE' });
  const [vendorId, setVendorId] = useState(po?.vendor.id ?? params.get('vendor') ?? '');
  const [orderDate, setOrderDate] = useState(po?.orderDate ?? today);
  const [expectedDate, setExpectedDate] = useState(po?.expectedDate ?? addDays(today, 5));
  const [notes, setNotes] = useState(po?.notes ?? '');
  const [lines, setLines] = useState<EditableLine[]>(po ? po.lines.map((l) => ({ itemId: l.itemId, description: l.description, unit: l.unit, quantity: l.quantity, unitPriceCents: l.unitPriceCents })) : [blankLine()]);
  const input = { vendorId, orderDate, expectedDate, notes: notes || null, lines };
  const save = useProcurementMutation(() => (po ? procurementService.updateOrder(po.id, input) : procurementService.createOrder(input)));
  const valid = vendorId && expectedDate >= orderDate && linesValid(lines);
  const vendor = vendors.data?.find((v) => v.id === vendorId);

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link to={po ? `/vendors/orders/${po.id}` : '/vendors/orders'} className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> {po ? po.poNumber : 'Purchase orders'}</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{po ? `Edit ${po.poNumber}` : 'New purchase order'}</h1>
      </div>
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Vendor" className="sm:col-span-2" htmlFor="po-vendor">
            <SelectInput id="po-vendor" value={vendorId} onChange={(e) => { setVendorId(e.target.value); setLines([blankLine()]); }}>
              <option value="">Choose a vendor…</option>
              {vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}{v.requiresPo ? ' (PO vendor)' : ''}</option>)}
            </SelectInput>
          </Field>
          <Field label="Order date" htmlFor="po-date"><TextInput id="po-date" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} /></Field>
          <Field label="Expected delivery" error={expectedDate < orderDate ? 'Before the order date' : undefined} htmlFor="po-exp"><TextInput id="po-exp" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} /></Field>
        </div>
        {vendor && <p className="mt-2 text-xs text-ink-muted">{termsLabel(vendor.paymentTerms)} · prices from the vendor catalog are the agreed prices used for invoice matching.</p>}
        <div className="mt-4"><LineItemsEditor vendorId={vendorId} lines={lines} onChange={setLines} /></div>
        <Field label="Notes to vendor" className="mt-3" htmlFor="po-notes"><TextArea id="po-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="mt-3"><MutationError error={save.error} /></div>
        <div className="mt-4 flex justify-end gap-2 border-t border-line pt-3">
          <Button variant="primary" disabled={!valid} loading={save.isPending} onClick={async () => { const r = await save.mutateAsync(undefined); navigate(`/vendors/orders/${r.id}`); }}>{po ? 'Save draft' : 'Create draft'}</Button>
        </div>
      </Card>
    </>
  );
}

// ── Detail ────────────────────────────────────────────────────────────────

export function OrderPage() {
  const { id = '' } = useParams();
  const q = usePurchaseOrder(id);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  return <OrderDetail po={q.data} />;
}

function OrderDetail({ po }: { po: PoDetail }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'receive' | 'cancel' | 'reject' | null>(null);
  const act = useProcurementMutation((fn: () => Promise<unknown>) => fn());
  const del = useProcurementMutation(() => procurementService.deleteOrder(po.id));
  const invoiced = po.invoices.some((i) => i.status !== 'VOID' && i.status !== 'DRAFT');
  const paid = po.invoices.length > 0 && po.invoices.filter((i) => i.status !== 'VOID').every((i) => i.status === 'PAID');
  const canInvoice = ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(po.status);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/vendors/orders" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Purchase orders</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{po.poNumber}</h1>
        <PoStatusBadge status={po.status} late={po.isLate} />
        <span className="ml-auto flex flex-wrap gap-2">
          {po.status === 'DRAFT' && (
            <>
              <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={async () => { await del.mutateAsync(undefined); navigate('/vendors/orders'); }}>Delete</Button>
              <ButtonLink to={`/vendors/orders/${po.id}/edit`}>Edit</ButtonLink>
              <Button variant="primary" icon={<Send className="size-4" />} loading={act.isPending} onClick={() => act.mutate(() => procurementService.submitOrder(po.id))}>Submit for approval</Button>
            </>
          )}
          {po.status === 'SUBMITTED' && (
            <>
              <Button icon={<Undo2 className="size-4" />} onClick={() => setDialog('reject')}>Return to draft</Button>
              <Button variant="primary" icon={<CheckCircle2 className="size-4" />} loading={act.isPending} onClick={() => act.mutate(() => procurementService.approveOrder(po.id))}>Approve</Button>
            </>
          )}
          {po.status === 'APPROVED' && <Button variant="primary" icon={<Send className="size-4" />} loading={act.isPending} onClick={() => act.mutate(() => procurementService.markOrdered(po.id))}>Mark sent to vendor</Button>}
          {['ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status) && <Button variant="primary" icon={<PackageCheck className="size-4" />} onClick={() => setDialog('receive')}>Receive goods</Button>}
          {canInvoice && <ButtonLink to={`/vendors/invoices/new?po=${po.id}`} icon={<FileText className="size-4" />}>Record vendor invoice</ButtonLink>}
          {['DRAFT', 'SUBMITTED', 'APPROVED', 'ORDERED'].includes(po.status) && po.receipts.length === 0 && <Button icon={<Ban className="size-4" />} onClick={() => setDialog('cancel')}>Cancel</Button>}
        </span>
      </div>
      <MutationError error={act.error ?? del.error} />

      <Card>
        <PoStepper status={po.status} invoiced={invoiced} paid={paid} />
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm md:grid-cols-5">
          <div><dt className="text-xs text-ink-muted">Vendor</dt><dd><VendorLink {...po.vendor} /><span className="block text-xs text-ink-muted">{termsLabel(po.vendor.paymentTerms)}</span></dd></div>
          <div><dt className="text-xs text-ink-muted">Ordered</dt><dd>{formatDay(po.orderDate)}</dd></div>
          <div><dt className="text-xs text-ink-muted">Expected</dt><dd className={po.isLate ? 'font-medium text-critical' : ''}>{formatDay(po.expectedDate)}</dd></div>
          <div><dt className="text-xs text-ink-muted">Total</dt><dd className="font-semibold"><Money cents={po.totalCents} /></dd></div>
          <div><dt className="text-xs text-ink-muted">From request</dt><dd>{po.requests.length ? po.requests.map((r) => `${r.requestNumber} (${r.requestedBy})`).join(', ') : '—'}</dd></div>
        </dl>
        {(po.notes || po.reviewNote || po.cancelledReason) && (
          <div className="mt-3 space-y-1 text-sm text-ink-muted">
            {po.notes && <p>{po.notes}</p>}
            {po.reviewNote && <p className="text-ink">Review note: {po.reviewNote}</p>}
            {po.cancelledReason && <p className="text-critical">Cancelled: {po.cancelledReason}</p>}
          </div>
        )}
      </Card>

      <Card className="mt-5" flush title="Lines">
        <DataTable caption="Purchase order lines" rows={po.lines} rowKey={(l) => l.id} columns={[
          { key: 'd', header: 'Item', cell: (l) => <span>{l.description}<span className="block text-xs text-ink-muted">{l.account.code} {l.account.name}</span></span> },
          { key: 'q', header: 'Ordered', numeric: true, cell: (l) => `${l.quantity} ${l.unit}` },
          { key: 'p', header: 'Price', numeric: true, cell: (l) => <Money cents={l.unitPriceCents} /> },
          { key: 'a', header: 'Amount', numeric: true, cell: (l) => <Money cents={l.amountCents} /> },
          { key: 'r', header: 'Received', numeric: true, cell: (l) => <span className={l.receivedQty < l.quantity && po.status !== 'DRAFT' ? 'text-warning' : ''}>{l.receivedQty}</span> },
          { key: 'i', header: 'Invoiced', numeric: true, cell: (l) => l.invoicedQty },
        ]} />
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card flush title="Goods receipts">
          {po.receipts.length === 0 ? <p className="px-4 py-3 text-sm text-ink-muted">Nothing received yet.</p> : (
            <ul className="divide-y divide-line">
              {po.receipts.map((r) => (
                <li key={r.id} className="px-4 py-2.5 text-sm">
                  <span className="flex justify-between"><span className="tabular font-medium">{r.receiptNumber}</span><span className={r.onTime ? 'text-good' : 'text-critical'}>{r.onTime ? 'On time' : 'Late'}</span></span>
                  <span className="block text-xs text-ink-muted">{formatDay(r.receivedOn)}{r.receivedBy ? ` · ${r.receivedBy}` : ''} · {r.lines.reduce((s, l) => s + l.quantityReceived, 0)} units{r.lines.some((l) => l.quantityRejected) ? `, ${r.lines.reduce((s, l) => s + l.quantityRejected, 0)} rejected` : ''}</span>
                  {r.notes && <span className="block text-xs text-ink">{r.notes}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card flush title="Vendor invoices">
          {po.invoices.length === 0 ? <p className="px-4 py-3 text-sm text-ink-muted">No invoice yet.</p> : (
            <ul className="divide-y divide-line">
              {po.invoices.map((i) => (
                <li key={i.id} className="px-4 py-2.5 text-sm">
                  <span className="flex justify-between gap-2"><InvoiceLink {...i} /><Money cents={i.amountCents} /></span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"><MatchBadge status={i.matchStatus} />{i.status.toLowerCase()}{i.accrualEntry && <> · <EntryLink {...i.accrualEntry} /></>}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Timeline">
          <ol className="space-y-2 text-sm">
            {po.timeline.map((t, i) => <li key={i} className="flex gap-3"><span className="w-16 shrink-0 text-xs tabular text-ink-muted">{formatDay(t.date, 'short')}</span><span className="text-ink">{t.label}</span></li>)}
          </ol>
        </Card>
      </div>

      {dialog === 'receive' && <ReceiveDialog po={po} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <ReasonDialog title={`Cancel ${po.poNumber}`} label="Reason" danger submit="Cancel order" onClose={() => setDialog(null)} run={(reason) => procurementService.cancelOrder(po.id, reason)} />}
      {dialog === 'reject' && <ReasonDialog title={`Return ${po.poNumber} to draft`} label="What needs to change?" submit="Return to draft" onClose={() => setDialog(null)} run={(note) => procurementService.rejectOrder(po.id, note)} />}
    </>
  );
}

function ReasonDialog({ title, label, submit, danger, onClose, run }: { title: string; label: string; submit: string; danger?: boolean; onClose: () => void; run: (text: string) => Promise<unknown> }) {
  const [text, setText] = useState('');
  const m = useProcurementMutation(() => run(text));
  return (
    <Dialog open onClose={onClose} title={title}
      footer={<><Button onClick={onClose}>Back</Button><Button variant={danger ? 'danger' : 'primary'} disabled={text.trim().length < 3} loading={m.isPending} onClick={async () => { await m.mutateAsync(undefined); onClose(); }}>{submit}</Button></>}>
      <Field label={label} htmlFor="rs-text"><TextInput id="rs-text" value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={m.error} /></div>
    </Dialog>
  );
}
