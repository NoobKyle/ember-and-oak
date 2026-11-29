import { AlertTriangle, ArrowLeft, Banknote, Ban, CheckCircle2, FileText, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useProcurementMutation, usePurchaseOrder, useVendorInvoice, useVendorInvoices, useVendors } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { EntryLink, MutationError, SummaryStat, useBusinessDate } from '@/features/finance/components/common';
import { IssueBadge, MatchBadge, PoLink, termsLabel, VendorLink } from '../components/common';
import { PayDialog } from '../components/PayDialog';
import type { InvoiceDetail, InvoiceInput, MatchIssue } from '../types';

// ── List ──────────────────────────────────────────────────────────────────

const FILTERS = [
  { value: 'REVIEW', label: 'Review queue' }, { value: 'EXCEPTION', label: 'On hold' }, { value: 'UNPAID', label: 'Approved, unpaid' }, { value: 'all', label: 'All PO invoices' },
] as const;

export function InvoicesPage() {
  const [params, setParams] = useSearchParams();
  const filter = (params.get('filter') ?? 'REVIEW') as (typeof FILTERS)[number]['value'];
  const query = filter === 'EXCEPTION' ? { match: 'EXCEPTION' } : filter === 'all' ? {} : { status: filter };
  const q = useVendorInvoices(query);
  return (
    <>
      <PageHeader title="Vendor invoices" subtitle="Steps 6–8: record the invoice, match it to the PO and receipt, then approve"
        actions={<ButtonLink to="/vendors/invoices/new" variant="primary" icon={<Plus className="size-4" />}>Record invoice</ButtonLink>} />
      <div className="mb-4"><LearnPanel topic="threeWayMatch" /></div>
      <Card flush>
        <div className="border-b border-line px-4 py-2.5">
          <Segmented label="Filter" value={filter} onChange={(v) => setParams({ filter: v }, { replace: true })} options={FILTERS.map((f) => ({ ...f }))} />
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="Nothing here" />}>
          {(rows) => (
            <DataTable caption="Vendor invoices" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Invoice', cell: (r) => <span><Link to={`/vendors/invoices/${r.id}`} className="tabular font-medium text-accent-strong hover:underline">{r.billNumber}</Link><span className="block text-xs text-ink-muted">{formatDay(r.issueDate, 'short')}</span></span> },
              { key: 'v', header: 'Vendor', cell: (r) => <VendorLink {...r.vendor} /> },
              { key: 'p', header: 'PO', cell: (r) => (r.purchaseOrder ? <PoLink {...r.purchaseOrder} /> : <span className="text-ink-subtle">None</span>) },
              { key: 'a', header: 'Amount', numeric: true, cell: (r) => <Money cents={r.amountCents} /> },
              { key: 'm', header: 'Match', cell: (r) => <span className="inline-flex flex-wrap gap-1"><MatchBadge status={r.matchStatus} />{r.issueTypes.map((t) => <IssueBadge key={t} type={t} />)}</span> },
              { key: 'd', header: 'Due', cell: (r) => <span className={r.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(r.dueDate, 'short')}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status === 'DRAFT' ? 'PENDING' : r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
    </>
  );
}

// ── Match view ────────────────────────────────────────────────────────────

export function InvoicePage() {
  const { id = '' } = useParams();
  const q = useVendorInvoice(id);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  return <InvoiceDetailView inv={q.data} />;
}

function InvoiceDetailView({ inv }: { inv: InvoiceDetail }) {
  const [dialog, setDialog] = useState<'accept' | 'void' | 'pay' | null>(null);
  const [issue, setIssue] = useState<MatchIssue | null>(null);
  const approve = useProcurementMutation(() => procurementService.approveInvoice(inv.id));
  const rematch = useProcurementMutation(() => procurementService.rematch(inv.id));
  const draft = inv.status === 'DRAFT';
  const open = inv.issues.filter((i) => i.resolution === 'OPEN');
  const past = inv.issues.filter((i) => i.resolution !== 'OPEN');

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/vendors/invoices" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Invoices</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{inv.vendor.name} · <span className="tabular">{inv.billNumber}</span></h1>
        <MatchBadge status={inv.matchStatus} />
        <StatusBadge status={inv.status === 'DRAFT' ? 'PENDING' : inv.status} />
        <span className="ml-auto flex flex-wrap gap-2">
          {draft && <Button icon={<RefreshCw className="size-4" />} loading={rematch.isPending} onClick={() => rematch.mutate(undefined)}>Re-run match</Button>}
          {draft && <ButtonLink to={`/vendors/invoices/${inv.id}/edit`} icon={<Pencil className="size-4" />}>Edit invoice</ButtonLink>}
          {(draft || (inv.status === 'OPEN' && inv.paidCents === 0)) && <Button icon={<Ban className="size-4" />} onClick={() => setDialog('void')}>{draft ? 'Reject / void' : 'Void'}</Button>}
          {draft && (
            <Button variant="primary" icon={<CheckCircle2 className="size-4" />} disabled={inv.matchStatus === 'EXCEPTION'} loading={approve.isPending} onClick={() => approve.mutate(undefined)}
              title={inv.matchStatus === 'EXCEPTION' ? 'Resolve every open issue first' : undefined}>Approve &amp; post</Button>
          )}
          {['OPEN', 'PARTIAL'].includes(inv.status) && <Button variant="primary" icon={<Banknote className="size-4" />} onClick={() => setDialog('pay')}>Record payment</Button>}
        </span>
      </div>
      <MutationError error={approve.error ?? rematch.error} />

      {open.length > 0 && (
        <div role="alert" className="mb-4 rounded-lg border border-critical/30 bg-critical-soft p-4">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-critical"><AlertTriangle className="size-4" aria-hidden /> On hold: {open.length} difference{open.length === 1 ? '' : 's'} to resolve before approval</p>
          <ul className="mt-2 space-y-2">
            {open.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-md bg-surface px-3 py-2 text-sm">
                <IssueBadge type={i.type} />
                <span className="min-w-0 flex-1 text-ink">{i.message}</span>
                {i.varianceCents !== 0 && <span className="text-xs text-ink-muted">Variance <Money cents={i.varianceCents} /></span>}
                <Button className="h-7 text-xs" icon={<ShieldCheck className="size-3.5" />} onClick={() => { setIssue(i); setDialog('accept'); }}>Accept with note</Button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-muted">
            {open.some((i) => i.type === 'DUPLICATE') ? 'A duplicate should normally be rejected (voided), not paid twice. ' : ''}
            Fix the invoice if the vendor made an error, receive the missing goods, or accept a difference you’ve agreed with the vendor.
          </p>
        </div>
      )}

      <Card>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <SummaryStat label="Invoice total"><Money cents={inv.amountCents} /></SummaryStat>
          <SummaryStat label="Open balance"><Money cents={inv.balanceCents} /></SummaryStat>
          <SummaryStat label="Invoice date">{formatDay(inv.issueDate)}</SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Due <LearnTip topic="paymentTerms" /></span>} tone={inv.isOverdue ? 'critical' : undefined}>{formatDay(inv.dueDate)}</SummaryStat>
          <SummaryStat label="Purchase order">{inv.purchaseOrder ? <PoLink {...inv.purchaseOrder} /> : <span className="text-ink-subtle">{inv.vendor.requiresPo ? 'Missing' : 'Not required'}</span>}</SummaryStat>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">
          <VendorLink {...inv.vendor} /> · {termsLabel(inv.vendor.paymentTerms)} · {inv.description}
          {inv.entries.map((e) => <span key={e.id}> · <EntryLink {...e} /></span>)}
          {inv.overrideReason && <span className="block text-ink">Accepted: {inv.overrideReason}</span>}
        </p>
      </Card>

      {inv.purchaseOrder ? (
        <Card className="mt-5" flush title={<span className="inline-flex items-center gap-1">Three-way match <LearnTip topic="threeWayMatch" /></span>} description="Purchase order · Goods received · Vendor invoice">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted text-xs text-ink-muted">
                  <th className="px-3 py-2 text-left font-medium" rowSpan={2}>Item</th>
                  <th className="border-l border-line px-3 py-1 text-center font-medium" colSpan={2}>1 · Purchase order</th>
                  <th className="border-l border-line px-3 py-1 text-center font-medium" colSpan={2}>2 · Received</th>
                  <th className="border-l border-line px-3 py-1 text-center font-medium" colSpan={3}>3 · Invoiced</th>
                </tr>
                <tr className="border-b border-line bg-surface-muted text-xs text-ink-muted">
                  <th className="border-l border-line px-3 py-1 text-right font-medium">Qty</th><th className="px-3 py-1 text-right font-medium">Price</th>
                  <th className="border-l border-line px-3 py-1 text-right font-medium">Qty</th><th className="px-3 py-1 text-right font-medium">Billed before</th>
                  <th className="border-l border-line px-3 py-1 text-right font-medium">Qty</th><th className="px-3 py-1 text-right font-medium">Price</th><th className="px-3 py-1 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {inv.comparison.map((r) => (
                  <tr key={r.poLineId} className="border-b border-line">
                    <td className="px-3 py-2">{r.description}<span className="block text-xs text-ink-muted">{r.unit}</span></td>
                    <td className="border-l border-line px-3 py-2 text-right tabular">{r.orderedQty}</td>
                    <td className="px-3 py-2 text-right"><Money cents={r.poUnitCents} /></td>
                    <td className="border-l border-line px-3 py-2 text-right tabular">{r.receivedQty}</td>
                    <td className="px-3 py-2 text-right tabular text-ink-muted">{r.invoicedElsewhere || '—'}</td>
                    <Cell ok={r.quantityOk} className="border-l border-line">{r.billedQty || '—'}</Cell>
                    <Cell ok={r.priceOk}>{r.billedUnitCents !== null ? <Money cents={r.billedUnitCents} /> : '—'}</Cell>
                    <td className="px-3 py-2 text-right"><Money cents={r.billedAmountCents} /></td>
                  </tr>
                ))}
                {inv.extras.map((x) => (
                  <tr key={x.id} className="border-b border-line">
                    <td className="px-3 py-2">{x.description}<span className="block text-xs text-critical">Not on the PO</span></td>
                    <td className="border-l border-line px-3 py-2 text-right text-ink-subtle" colSpan={2}>—</td>
                    <td className="border-l border-line px-3 py-2 text-right text-ink-subtle" colSpan={2}>—</td>
                    <Cell ok={false} className="border-l border-line">{x.quantity ?? '—'}</Cell>
                    <Cell ok={false}>{x.unitPriceCents !== null ? <Money cents={x.unitPriceCents} /> : '—'}</Cell>
                    <td className="px-3 py-2 text-right"><Money cents={x.amountCents} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold"><td className="px-3 py-2" colSpan={7}>Invoice total</td><td className="px-3 py-2 text-right"><Money cents={inv.amountCents} /></td></tr>
              </tfoot>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="mt-5" flush title="Invoice lines">
          <DataTable caption="Invoice lines" rows={inv.invoiceLines} rowKey={(l) => l.id} columns={[
            { key: 'd', header: 'Description', cell: (l) => l.description },
            { key: 'q', header: 'Qty', numeric: true, cell: (l) => l.quantity ?? '—' },
            { key: 'p', header: 'Price', numeric: true, cell: (l) => (l.unitPriceCents !== null ? <Money cents={l.unitPriceCents} /> : '—') },
            { key: 'a', header: 'Amount', numeric: true, cell: (l) => <Money cents={l.amountCents} /> },
          ]} />
        </Card>
      )}

      {(past.length > 0 || inv.payments.length > 0) && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {past.length > 0 && (
            <Card title="Resolved differences" flush>
              <ul className="divide-y divide-line">
                {past.map((i) => (
                  <li key={i.id} className="px-4 py-2.5 text-sm">
                    <span className="flex flex-wrap items-center gap-2"><IssueBadge type={i.type} /><StatusBadge status={i.resolution} />{i.resolvedOn && <span className="text-xs text-ink-muted">{formatDay(i.resolvedOn)}</span>}</span>
                    <span className="mt-1 block text-ink-muted">{i.message}</span>
                    {i.note && <span className="block text-ink">Note: {i.note}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {inv.payments.length > 0 && (
            <Card title="Payments" flush>
              <DataTable caption="Payments" rows={inv.payments} rowKey={(p) => p.id} columns={[
                { key: 'd', header: 'Date', cell: (p) => formatDay(p.date) },
                { key: 'm', header: 'Method', cell: (p) => p.method },
                { key: 'a', header: 'Amount', numeric: true, cell: (p) => <Money cents={p.amountCents} /> },
              ]} />
            </Card>
          )}
        </div>
      )}

      {dialog === 'accept' && issue && <AcceptDialog inv={inv} issue={issue} onClose={() => { setDialog(null); setIssue(null); }} />}
      {dialog === 'void' && <VoidDialog inv={inv} onClose={() => setDialog(null)} />}
      {dialog === 'pay' && <PayDialog inv={inv} onClose={() => setDialog(null)} />}
    </>
  );
}

function Cell({ ok, className, children }: { ok: boolean; className?: string; children: ReactNode }) {
  return (
    <td className={cn('px-3 py-2 text-right tabular', !ok && 'bg-critical-soft font-semibold text-critical', className)}>
      {children}{!ok && <span className="sr-only"> (mismatch)</span>}
    </td>
  );
}

function AcceptDialog({ inv, issue, onClose }: { inv: InvoiceDetail; issue: MatchIssue; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = useProcurementMutation(() => procurementService.acceptIssue(inv.id, issue.id, note));
  return (
    <Dialog open onClose={onClose} title="Accept this difference?" description={issue.message}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={note.trim().length < 3} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Accept with note</Button></>}>
      <Field label="Why is it acceptable? (kept in the audit log)" htmlFor="ac-note"><TextInput id="ac-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Agreed surcharge, confirmed by phone" /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function VoidDialog({ inv, onClose }: { inv: InvoiceDetail; onClose: () => void }) {
  const [reason, setReason] = useState(inv.issues.some((i) => i.type === 'DUPLICATE' && i.resolution === 'OPEN') ? 'Duplicate invoice' : '');
  const run = useProcurementMutation(() => procurementService.voidInvoice(inv.id, reason));
  return (
    <Dialog open onClose={onClose} title={`Void ${inv.billNumber}`} description={inv.status === 'DRAFT' ? 'The invoice was never posted, so voiding it has no effect on the books.' : 'Voiding reverses the accrual entry.'}
      footer={<><Button onClick={onClose}>Back</Button><Button variant="danger" icon={<Trash2 className="size-4" />} disabled={reason.trim().length < 3} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Void invoice</Button></>}>
      <Field label="Reason" htmlFor="vd-reason"><TextInput id="vd-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

// ── Record / edit ─────────────────────────────────────────────────────────

type Line = InvoiceInput['lines'][number];

export function InvoiceEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = useVendorInvoice(id ?? '');
  if (id && existing.isPending) return <Card><Skeleton className="h-80 w-full" /></Card>;
  if (id && existing.isError) return <ErrorMessage error={existing.error} />;
  return <InvoiceEditor inv={id ? existing.data : undefined} poId={params.get('po') ?? existing.data?.purchaseOrder?.id ?? undefined} />;
}

function InvoiceEditor({ inv, poId: initialPo }: { inv?: InvoiceDetail; poId?: string }) {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const vendors = useVendors({});
  const poId = initialPo ?? '';
  const po = usePurchaseOrder(poId);
  const [head, setHead] = useState({ vendorId: inv?.vendor.id ?? '', billNumber: inv?.billNumber ?? '', issueDate: inv?.issueDate ?? today, description: inv?.description ?? '' });
  const [lines, setLines] = useState<Line[]>(inv?.invoiceLines.map((l) => ({ poLineId: l.poLineId, accountId: l.accountId, description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })) ?? []);

  // Prefill from the PO: what was received and not yet invoiced, at the PO price.
  useEffect(() => {
    if (!poId || inv) return;
    void procurementService.invoiceDraft(poId).then((d) => {
      setHead((h) => ({ ...h, vendorId: d.vendorId, description: h.description || d.description }));
      setLines(d.lines);
    });
  }, [poId, inv]);

  const input: InvoiceInput = {
    ...head, purchaseOrderId: poId || null,
    lines: lines.map((l) => (l.poLineId ? { ...l, amountCents: undefined } : { ...l, amountCents: l.quantity && l.unitPriceCents ? l.quantity * l.unitPriceCents : l.amountCents })),
  };
  const save = useProcurementMutation(() => (inv ? procurementService.updateInvoice(inv.id, input) : procurementService.createInvoice(input)));
  const total = lines.reduce((s, l) => s + (l.quantity && l.unitPriceCents ? l.quantity * l.unitPriceCents : l.amountCents ?? 0), 0);
  const valid = head.vendorId && head.billNumber.trim() && head.description.trim().length >= 2 && lines.length > 0 && total > 0;
  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const poLine = (id?: string | null) => po.data?.lines.find((l) => l.id === id);

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link to={inv ? `/vendors/invoices/${inv.id}` : '/vendors/invoices'} className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> {inv ? inv.billNumber : 'Invoices'}</Link>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{inv ? 'Edit vendor invoice' : 'Record vendor invoice'}</h1>
      </div>
      <Card>
        <p className="mb-3 text-xs text-ink-muted">Enter what the vendor’s invoice actually says. The match then compares it with the PO and the goods receipt; nothing posts until you approve.</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Vendor" htmlFor="iv-vendor">
            <SelectInput id="iv-vendor" value={head.vendorId} disabled={Boolean(poId)} onChange={(e) => { setHead({ ...head, vendorId: e.target.value }); setLines([]); }}>
              <option value="">Choose…</option>{vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </SelectInput>
          </Field>
          <Field label="Purchase order" htmlFor="iv-po">
            <TextInput id="iv-po" readOnly value={po.data ? `${po.data.poNumber} (${po.data.status.toLowerCase().replace('_', ' ')})` : poId ? 'Loading…' : 'None'} />
          </Field>
          <Field label="Vendor invoice #" htmlFor="iv-num"><TextInput id="iv-num" value={head.billNumber} onChange={(e) => setHead({ ...head, billNumber: e.target.value })} /></Field>
          <Field label="Invoice date" htmlFor="iv-date"><TextInput id="iv-date" type="date" value={head.issueDate} onChange={(e) => setHead({ ...head, issueDate: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-4" htmlFor="iv-desc"><TextInput id="iv-desc" value={head.description} onChange={(e) => setHead({ ...head, description: e.target.value })} /></Field>
        </div>

        <table className="mt-4 w-full text-sm">
          <thead><tr className="border-b border-line text-xs text-ink-muted"><th className="py-1.5 text-left font-medium">Line</th><th className="w-24 px-2 text-right font-medium">Qty</th><th className="w-32 px-2 text-right font-medium">Unit price</th><th className="w-28 text-right font-medium">Amount</th><th className="w-10" /></tr></thead>
          <tbody>
            {lines.map((l, i) => {
              const pl = poLine(l.poLineId);
              return (
                <tr key={i} className="border-b border-line align-top">
                  <td className="py-1.5 pr-2">
                    <TextInput aria-label={`Line ${i + 1} description`} value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
                    {pl && <span className="mt-0.5 block text-xs text-ink-muted">PO: {pl.quantity} @ <Money cents={pl.unitPriceCents} /> · received {pl.receivedQty}</span>}
                  </td>
                  <td className="px-2 py-1.5"><TextInput aria-label={`Line ${i + 1} quantity`} type="number" min={1} className="text-right" value={l.quantity ?? ''} onChange={(e) => set(i, { quantity: e.target.value ? Math.round(Number(e.target.value)) : null })} /></td>
                  <td className="px-2 py-1.5"><MoneyInput aria-label={`Line ${i + 1} unit price`} value={l.unitPriceCents ?? 0} onChange={(n) => set(i, { unitPriceCents: n })} /></td>
                  <td className="py-2 text-right"><Money cents={l.quantity && l.unitPriceCents ? l.quantity * l.unitPriceCents : l.amountCents ?? 0} /></td>
                  <td className="py-1.5 text-right"><Button aria-label={`Remove line ${i + 1}`} className="h-8 px-2" icon={<Trash2 className="size-3.5" />} onClick={() => setLines(lines.filter((_, j) => j !== i))} /></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="py-2">
                <Button className="h-7 text-xs" icon={<Plus className="size-3.5" />} onClick={() => setLines([...lines, { poLineId: null, description: '', quantity: 1, unitPriceCents: 0 }])}>
                  {poId ? 'Add charge not on PO' : 'Add line'}
                </Button>
              </td>
              <td className="py-2 text-right font-semibold"><Money cents={total} /></td>
              <td />
            </tr>
          </tfoot>
        </table>
        <div className="mt-3"><MutationError error={save.error} /></div>
        <div className="mt-4 flex justify-end border-t border-line pt-3">
          <Button variant="primary" disabled={!valid} loading={save.isPending} onClick={async () => { const r = await save.mutateAsync(undefined); navigate(`/vendors/invoices/${r.id}`); }}>
            {inv ? 'Save & re-match' : 'Save & match'}
          </Button>
        </div>
        {!poId && !inv && (
          <p className="mt-2 text-xs text-ink-muted">Invoicing against a purchase order? Open the PO and choose “Record vendor invoice” to prefill the lines. Suppliers that require a PO are held without one.</p>
        )}
      </Card>
    </>
  );
}
