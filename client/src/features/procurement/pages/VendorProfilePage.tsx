import { VENDOR_CONTRACT_TYPES } from '@ember/shared';
import { ArrowLeft, FileSignature, Package, Pencil, Plus, ShoppingCart, UserRoundCog } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useProcurementMutation, useVendor } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { formatDay, humanize } from '@/utils/format';
import { EntryLink, MutationError, SummaryStat } from '@/features/finance/components/common';
import { MaintenanceStatusBadge } from '@/features/inventory/components/common';
import { categoryLabel, InvoiceLink, MatchBadge, PoLink, PoStatusBadge, termsLabel } from '../components/common';
import type { VendorProfile } from '../types';
import { VendorDialog } from '../components/VendorDialog';

type Tab = 'general' | 'contracts' | 'orders' | 'invoices' | 'payments' | 'catalog' | 'assets' | 'notes';

export function VendorProfilePage() {
  const { id = '' } = useParams();
  const q = useVendor(id);
  const [tab, setTab] = useState<Tab>('general');
  const [dialog, setDialog] = useState<'edit' | 'status' | 'contract' | 'item' | null>(null);
  if (q.isPending) return <Card><Skeleton className="h-96 w-full" /></Card>;
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  const v = q.data;

  return (
    <>
      <Link to="/vendors/directory" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Vendors</Link>
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-ink">{v.name}</h1>
              <StatusBadge status={v.status} />
              {v.requiresPo && <Badge tone="info">PO required</Badge>}
            </div>
            <p className="text-sm text-ink-muted"><span className="tabular">{v.vendorNumber}</span> · {categoryLabel(v.category)} · {termsLabel(v.paymentTerms)}</p>
            {v.statusReason && <p className="mt-1 text-xs text-warning">{v.status === 'ON_HOLD' ? 'On hold' : 'Inactive'}: {v.statusReason}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {v.status === 'ACTIVE' && <ButtonLink to={`/vendors/orders/new?vendor=${v.id}`} variant="primary" icon={<ShoppingCart className="size-4" />}>New PO</ButtonLink>}
            <Button icon={<Pencil className="size-4" />} onClick={() => setDialog('edit')}>Edit</Button>
            <Button icon={<UserRoundCog className="size-4" />} onClick={() => setDialog('status')}>Change status</Button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 md:grid-cols-5">
          <SummaryStat label="Spend, last 12 months"><Money cents={v.totals.last12mCents} decimals={false} /></SummaryStat>
          <SummaryStat label="Total spend"><Money cents={v.totals.lifetimeCents} decimals={false} /></SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Outstanding <LearnTip topic="payablesProcess" /></span>}><Money cents={v.totals.outstandingCents} /></SummaryStat>
          <SummaryStat label="Overdue" tone={v.totals.overdueCents ? 'critical' : undefined}><Money cents={v.totals.overdueCents} /></SummaryStat>
          <SummaryStat label="POs / invoices">{v.totals.purchaseOrders} / {v.totals.invoices}</SummaryStat>
        </dl>
      </Card>

      <div className="my-4">
        <Segmented label="Vendor section" value={tab} onChange={setTab} options={[
          { value: 'general', label: 'General' }, { value: 'contracts', label: `Contracts (${v.contracts.length})` }, { value: 'orders', label: 'Purchase orders' },
          { value: 'invoices', label: 'Invoices' }, { value: 'payments', label: 'Payments' }, { value: 'catalog', label: `Catalog (${v.items.length})` },
          ...(v.assets.length || v.service.length ? [{ value: 'assets' as const, label: `Assets & service (${v.assets.length + v.service.length})` }] : []), { value: 'notes', label: 'Notes' },
        ]} />
      </div>

      {tab === 'general' && <GeneralTab v={v} />}
      {tab === 'contracts' && (
        <Card flush title="Contracts" action={<Button className="h-7 text-xs" icon={<Plus className="size-3.5" />} onClick={() => setDialog('contract')}>Add contract</Button>}>
          <DataTable caption="Contracts" rows={v.contracts} rowKey={(c) => c.id} empty={<EmptyState icon={FileSignature} compact title="No contracts on file" />} columns={[
            { key: 't', header: 'Contract', cell: (c) => <span><Link to={`/legal/contracts/${c.id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{c.contractNumber && <span className="tabular mr-1.5 text-accent-strong">{c.contractNumber}</span>}{c.title}</Link>{c.terms && <span className="block max-w-lg text-xs text-ink-muted">{c.terms}</span>}</span> },
            { key: 'y', header: 'Type', cell: (c) => humanize(c.type) },
            { key: 'd', header: 'Term', cell: (c) => <span className="whitespace-nowrap">{formatDay(c.startDate, 'short')} – {c.endDate ? formatDay(c.endDate) : 'open-ended'}{c.autoRenew && <span className="block text-xs text-ink-muted">auto-renews</span>}</span> },
            { key: 'v', header: 'Annual value', numeric: true, cell: (c) => (c.annualValueCents ? <Money cents={c.annualValueCents} decimals={false} /> : '—') },
            { key: 's', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
          ]} />
          {v.policies.length > 0 && (
            <div className="border-t border-line px-4 py-3 text-sm">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-subtle">Insurance policies with this carrier</p>
              <ul className="space-y-1">{v.policies.map((p) => <li key={p.id}><Link className="text-accent-strong hover:underline" to={`/legal/insurance/${p.id}`}>{p.title}</Link> <span className="text-xs text-ink-muted">{p.policyNumber} · expires {formatDay(p.expiresOn, 'short')} · <Money cents={p.premiumCents} decimals={false} />/yr</span></li>)}</ul>
            </div>
          )}
        </Card>
      )}
      {tab === 'orders' && (
        <Card flush title="Purchase orders">
          <DataTable caption="Purchase orders" rows={v.purchaseOrders} rowKey={(o) => o.id} empty={<EmptyState icon={ShoppingCart} compact title="No purchase orders" message={v.requiresPo ? undefined : 'This vendor bills without POs (services, utilities or rent).'} />} columns={[
            { key: 'n', header: 'PO', cell: (o) => <PoLink {...o} /> },
            { key: 'd', header: 'Ordered', cell: (o) => formatDay(o.orderDate) },
            { key: 'e', header: 'Expected', cell: (o) => formatDay(o.expectedDate) },
            { key: 't', header: 'Total', numeric: true, cell: (o) => <Money cents={o.totalCents} /> },
            { key: 's', header: 'Status', cell: (o) => <PoStatusBadge status={o.status} late={o.isLate} /> },
          ]} />
        </Card>
      )}
      {tab === 'invoices' && (
        <Card flush title="Invoices">
          <DataTable caption="Invoices" rows={v.invoices} rowKey={(b) => b.id} columns={[
            { key: 'n', header: 'Invoice', cell: (b) => <InvoiceLink {...b} /> },
            { key: 'd', header: 'Dated', cell: (b) => formatDay(b.issueDate) },
            { key: 'u', header: 'Due', cell: (b) => <span className={b.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(b.dueDate)}</span> },
            { key: 'a', header: 'Amount', numeric: true, cell: (b) => <Money cents={b.amountCents} /> },
            { key: 'b', header: 'Balance', numeric: true, cell: (b) => (b.balanceCents ? <Money cents={b.balanceCents} /> : '—') },
            { key: 'm', header: 'Match', cell: (b) => <MatchBadge status={b.matchStatus} /> },
            { key: 's', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
          ]} />
        </Card>
      )}
      {tab === 'payments' && (
        <Card flush title="Payment history">
          <DataTable caption="Payments" rows={v.payments} rowKey={(p) => p.id} empty={<p className="px-4 py-3 text-sm text-ink-muted">No payments yet.</p>} columns={[
            { key: 'd', header: 'Paid', cell: (p) => formatDay(p.date) },
            { key: 'b', header: 'Invoice', cell: (p) => <InvoiceLink id={p.billId} billNumber={p.billNumber} /> },
            { key: 'm', header: 'Method', cell: (p) => p.method },
            { key: 'a', header: 'Amount', numeric: true, cell: (p) => <Money cents={p.amountCents} /> },
            { key: 'e', header: 'Journal entry', cell: (p) => <EntryLink {...p.entry} /> },
          ]} />
        </Card>
      )}
      {tab === 'catalog' && (
        <Card flush title="Catalog" description="Agreed prices used on purchase orders and in matching" action={<Button className="h-7 text-xs" icon={<Plus className="size-3.5" />} onClick={() => setDialog('item')}>Add item</Button>}>
          <DataTable caption="Catalog items" rows={v.items} rowKey={(i) => i.id} empty={<EmptyState icon={Package} compact title="No catalog items" />} columns={[
            { key: 's', header: 'SKU', cell: (i) => <span className="tabular">{i.sku}</span> },
            { key: 'n', header: 'Item', cell: (i) => i.name },
            { key: 'u', header: 'Unit', cell: (i) => i.unit },
            { key: 'p', header: 'Price', numeric: true, cell: (i) => <Money cents={i.unitPriceCents} /> },
            { key: 'a', header: 'Posts to', cell: (i) => <span className="text-ink-muted">{i.account.code} {i.account.name}</span> },
          ]} />
        </Card>
      )}
      {tab === 'assets' && (
        <div className="space-y-5">
          {v.assets.length > 0 && (
            <Card flush title="Equipment bought from this vendor" description="Fixed assets in the register">
              <DataTable caption="Assets" rows={v.assets} rowKey={(a) => a.id} columns={[
                { key: 't', header: 'Asset', cell: (a) => <Link to={`/inventory/assets/${a.id}`} className="font-medium text-ink hover:text-accent-strong hover:underline"><span className="tabular text-accent-strong">{a.assetTag}</span> {a.name}</Link> },
                { key: 'p', header: 'Purchased', cell: (a) => formatDay(a.purchaseDate, 'short') },
                { key: 'c', header: 'Cost', numeric: true, cell: (a) => <Money cents={a.costCents} decimals={false} /> },
                { key: 'w', header: 'Warranty', cell: (a) => (a.warrantyExpiresOn ? formatDay(a.warrantyExpiresOn, 'short') : '—') },
                { key: 's', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
              ]} />
            </Card>
          )}
          {v.service.length > 0 && (
            <Card flush title="Service work" description="Maintenance, repairs and inspections by this provider">
              <DataTable caption="Service work" rows={v.service} rowKey={(t) => t.id} columns={[
                { key: 'd', header: 'Date', cell: (t) => formatDay(t.completedOn ?? t.dueDate, 'short') },
                { key: 'w', header: 'Work', cell: (t) => <Link to={`/operations/maintenance/${t.id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{t.title}</Link> },
                { key: 'a', header: 'Asset', cell: (t) => (t.asset ? <Link to={`/inventory/assets/${t.asset.id}`} className="tabular text-accent-strong hover:underline">{t.asset.assetTag}</Link> : '—') },
                { key: 'c', header: 'Cost', numeric: true, cell: (t) => (t.costCents ? <Money cents={t.costCents} /> : '—') },
                { key: 's', header: 'Status', cell: (t) => <MaintenanceStatusBadge status={t.status} /> },
              ]} />
            </Card>
          )}
        </div>
      )}
      {tab === 'notes' && <NotesTab v={v} />}

      {dialog === 'edit' && (
        <VendorDialog vendorId={v.id} onClose={() => setDialog(null)} initial={{
          name: v.name, category: v.category, contactName: v.contact.name ?? '', email: v.contact.email ?? '', phone: v.contact.phone ?? '', addressLine1: v.contact.addressLine1 ?? '',
          city: v.contact.city ?? '', state: v.contact.state ?? '', postalCode: v.contact.postalCode ?? '', paymentTerms: v.paymentTerms, accountNumber: v.accountNumber ?? '',
          taxIdRef: v.taxIdRef ?? '', w9OnFile: v.w9OnFile, requiresPo: v.requiresPo,
        }} />
      )}
      {dialog === 'status' && <StatusDialog v={v} onClose={() => setDialog(null)} />}
      {dialog === 'contract' && <ContractDialog v={v} onClose={() => setDialog(null)} />}
      {dialog === 'item' && <ItemDialog v={v} onClose={() => setDialog(null)} />}
    </>
  );
}

function Detail({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || <span className="text-ink-subtle">—</span>}</dd>
    </div>
  );
}

function GeneralTab({ v }: { v: VendorProfile }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="General & contact">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Detail label="Vendor ID">{v.vendorNumber}</Detail>
          <Detail label="Category">{categoryLabel(v.category)}</Detail>
          <Detail label={<span className="inline-flex items-center gap-1">Payment terms <LearnTip topic="paymentTerms" /></span>}>{termsLabel(v.paymentTerms)}</Detail>
          <Detail label="Contact person">{v.contact.name}</Detail>
          <Detail label="Email">{v.contact.email}</Detail>
          <Detail label="Phone">{v.contact.phone}</Detail>
          <Detail label="Business address">{v.contact.addressLine1 || v.contact.city ? [v.contact.addressLine1, [v.contact.city, v.contact.state].filter(Boolean).join(', '), v.contact.postalCode].filter(Boolean).join(' ') : null}</Detail>
          <Detail label="Our account number">{v.accountNumber}</Detail>
          <Detail label="Tax ID reference">{v.taxIdRef ? <span className="tabular">{v.taxIdRef} <span className="text-xs text-ink-muted">(fictional)</span></span> : null}</Detail>
          <Detail label="W-9">{v.w9OnFile ? 'On file' : <span className="text-warning">Not on file</span>}</Detail>
          <Detail label="Contract">{v.contract.status === 'NONE' ? 'None' : <span><StatusBadge status={v.contract.status} />{v.contract.endDate && <span className="ml-1 text-xs text-ink-muted">ends {formatDay(v.contract.endDate)}</span>}</span>}</Detail>
          <Detail label={<span className="inline-flex items-center gap-1">Purchasing <LearnTip topic="purchaseOrders" /></span>}>{v.requiresPo ? 'Purchase order required' : 'Invoices without a PO'}</Detail>
        </dl>
        {v.notes && <p className="mt-4 border-t border-line pt-3 text-sm text-ink-muted">{v.notes}</p>}
      </Card>
      <Card title="Documents" flush>
        {v.documents.length === 0 ? <p className="px-4 py-3 text-sm text-ink-muted">No documents linked.</p> : (
          <ul className="divide-y divide-line">
            {v.documents.map((d) => (
              <li key={d.id} className="px-4 py-2 text-sm">
                <Link to={`/documents/${d.id}`} className="text-accent-strong hover:underline">{d.title}</Link>
                <span className="block text-xs text-ink-muted">{humanize(d.category)}{d.expiresAt ? ` · expires ${formatDay(d.expiresAt)}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function NotesTab({ v }: { v: VendorProfile }) {
  const [body, setBody] = useState('');
  const add = useProcurementMutation(() => procurementService.addNote(v.id, body));
  return (
    <Card title="Notes">
      <div className="flex gap-2">
        <TextInput aria-label="New note" placeholder="Add a note about this vendor…" value={body} onChange={(e) => setBody(e.target.value)} />
        <Button variant="primary" disabled={body.trim().length < 2} loading={add.isPending} onClick={async () => { await add.mutateAsync(undefined); setBody(''); }}>Add</Button>
      </div>
      <MutationError error={add.error} />
      <ol className="mt-4 space-y-3">
        {v.notesLog.length === 0 && <li className="text-sm text-ink-muted">No notes yet.</li>}
        {v.notesLog.map((n) => (
          <li key={n.id} className="border-l-2 border-line pl-3">
            <p className="text-xs text-ink-muted">{formatDay(n.date)} · {n.author}</p>
            <p className="text-sm text-ink">{n.body}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function StatusDialog({ v, onClose }: { v: VendorProfile; onClose: () => void }) {
  const [status, setStatus] = useState(v.status === 'ACTIVE' ? 'ON_HOLD' : 'ACTIVE');
  const [reason, setReason] = useState('');
  const run = useProcurementMutation(() => procurementService.vendorStatus(v.id, status, reason));
  return (
    <Dialog open onClose={onClose} title={`Change status · ${v.name}`} description="On hold blocks new purchase orders; inactive also hides the vendor from new orders."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={reason.trim().length < 3 || status === v.status} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New status" htmlFor="vs-status"><SelectInput id="vs-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="INACTIVE">Inactive</option></SelectInput></Field>
        <Field label="Reason" htmlFor="vs-reason"><TextInput id="vs-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Invoice dispute" /></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function ContractDialog({ v, onClose }: { v: VendorProfile; onClose: () => void }) {
  const [c, setC] = useState({ title: '', type: 'SUPPLY', startDate: '', endDate: '', autoRenew: false, annualValueCents: 0, terms: '' });
  const run = useProcurementMutation(() => procurementService.saveContract(v.id, { ...c, endDate: c.endDate || null, annualValueCents: c.annualValueCents || null, terms: c.terms || null }));
  return (
    <Dialog open onClose={onClose} title={`Add contract · ${v.name}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={c.title.length < 3 || !c.startDate} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Save contract</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2" htmlFor="ct-title"><TextInput id="ct-title" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} /></Field>
        <Field label="Type" htmlFor="ct-type"><SelectInput id="ct-type" value={c.type} onChange={(e) => setC({ ...c, type: e.target.value })}>{VENDOR_CONTRACT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput></Field>
        <Field label="Annual value" htmlFor="ct-value"><MoneyInput id="ct-value" value={c.annualValueCents} onChange={(n) => setC({ ...c, annualValueCents: n })} /></Field>
        <Field label="Start" htmlFor="ct-start"><TextInput id="ct-start" type="date" value={c.startDate} onChange={(e) => setC({ ...c, startDate: e.target.value })} /></Field>
        <Field label="End (blank = open-ended)" htmlFor="ct-end"><TextInput id="ct-end" type="date" value={c.endDate} onChange={(e) => setC({ ...c, endDate: e.target.value })} /></Field>
        <Field label="Key terms" className="sm:col-span-2" htmlFor="ct-terms"><TextArea id="ct-terms" rows={3} value={c.terms} onChange={(e) => setC({ ...c, terms: e.target.value })} /></Field>
        <label className="inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-accent" checked={c.autoRenew} onChange={(e) => setC({ ...c, autoRenew: e.target.checked })} /> Renews automatically</label>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

function ItemDialog({ v, onClose }: { v: VendorProfile; onClose: () => void }) {
  const [i, setI] = useState({ sku: '', name: '', unit: 'each', unitPriceCents: 0 });
  const run = useProcurementMutation(() => procurementService.saveItem(v.id, { ...i, isActive: true }));
  return (
    <Dialog open onClose={onClose} title={`Add catalog item · ${v.name}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={i.sku.length < 2 || i.name.length < 2 || i.unitPriceCents <= 0} loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(); }}>Add item</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="SKU" htmlFor="it-sku"><TextInput id="it-sku" value={i.sku} onChange={(e) => setI({ ...i, sku: e.target.value.toUpperCase() })} /></Field>
        <Field label="Unit" htmlFor="it-unit"><TextInput id="it-unit" value={i.unit} onChange={(e) => setI({ ...i, unit: e.target.value })} /></Field>
        <Field label="Item" className="sm:col-span-2" htmlFor="it-name"><TextInput id="it-name" value={i.name} onChange={(e) => setI({ ...i, name: e.target.value })} /></Field>
        <Field label="Agreed price" htmlFor="it-price"><MoneyInput id="it-price" value={i.unitPriceCents} onChange={(n) => setI({ ...i, unitPriceCents: n })} /></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}
