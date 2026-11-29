import { INVENTORY_CATEGORIES } from '@ember/shared';
import { ArrowLeft, Boxes, ClipboardCheck, History, PackageMinus, Plus, Search, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { useLocations, useStockItem, useStockItems, useStockTransaction, useStockTransactions } from '@/hooks/useInventory';
import { formatDay } from '@/utils/format';
import { EntryLink, SummaryStat } from '@/features/finance/components/common';
import { categoryLabel, entryLabel, ItemLink, qty, QtyDelta, StockStatusBadge, TXN_META, TxnTypeBadge, unitCost } from '../components/common';
import { CountDialog, TransactionDialog } from '../components/StockDialogs';
import type { TxnType } from '../types';

// ── Stock list ─────────────────────────────────────────────────────────────

export function StockPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const q = useDebouncedValue(text.trim(), 200);
  const filter = { category: params.get('category') ?? '', location: params.get('location') ?? '', status: params.get('status') ?? '' };
  const items = useStockItems({ q: q || undefined, category: filter.category || undefined, location: filter.location || undefined, status: filter.status || undefined });
  const locations = useLocations();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  return (
    <>
      <PageHeader title="Stock" subtitle="Quantities are summed from recorded movements; value is weighted-average cost"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setRecording(true)}>Record stock</Button>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
            <TextInput aria-label="Search stock" placeholder="Name, SKU or supplier" value={text} onChange={(e) => setText(e.target.value)} className="pl-8" />
          </div>
          <SelectInput aria-label="Category" className="w-auto" value={filter.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>{INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </SelectInput>
          <SelectInput aria-label="Location" className="w-auto" value={filter.location} onChange={(e) => set('location', e.target.value)}>
            <option value="">All locations</option>{locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectInput>
          <SelectInput aria-label="Stock status" className="w-auto" value={filter.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Any level</option><option value="reorder">Needs reorder</option><option value="low">At or below reorder point</option><option value="out">Out of stock</option><option value="ok">In stock</option>
          </SelectInput>
          <LearnTip topic="inventoryValuation" />
        </div>
        <QueryState query={items} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Boxes} compact title="No items match" />}>
          {(rows) => (
            <DataTable caption="Stock items" rows={rows} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Item', cell: (r) => <span><ItemLink id={r.id} name={r.name} /><span className="block text-xs tabular text-ink-muted">{r.sku} · {categoryLabel(r.category)}</span></span> },
              { key: 'v', header: 'Supplier', cell: (r) => <span className="text-ink-muted">{r.vendor?.name ?? '—'}</span> },
              { key: 'l', header: 'Location', cell: (r) => <span className="text-ink-muted">{r.location.name}</span> },
              { key: 'q', header: 'On hand', numeric: true, cell: (r) => <span>{qty(r.onHand)} <span className="text-xs text-ink-muted">{r.unit}</span>{r.onOrder > 0 && <span className="block text-xs text-ink-muted">+{qty(r.onOrder)} on order</span>}</span> },
              { key: 'r', header: 'Reorder at', numeric: true, cell: (r) => qty(r.reorderPoint) },
              { key: 'c', header: 'Unit cost', numeric: true, cell: (r) => unitCost(r.unitCostCents) },
              { key: 'x', header: 'Value', numeric: true, cell: (r) => (r.valuation === 'ASSET' ? <Money cents={r.valueCents} /> : <span className="text-xs text-ink-subtle">expensed</span>) },
              { key: 'p', header: 'Last purchase', cell: (r) => (r.lastPurchaseDate ? formatDay(r.lastPurchaseDate, 'short') : '—') },
              { key: 's', header: 'Status', cell: (r) => <StockStatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
      {recording && <TransactionDialog onClose={() => setRecording(false)} />}
    </>
  );
}

// ── Item detail ────────────────────────────────────────────────────────────

export function ItemPage() {
  const { id = '' } = useParams();
  const q = useStockItem(id);
  const [dialog, setDialog] = useState<'usage' | 'count' | 'other' | null>(null);
  const [view, setView] = useState<'history' | 'purchases'>('history');
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  const i = q.data;
  const rows = view === 'history' ? i.history : i.purchases;
  return (
    <>
      <Link to="/inventory/items" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Stock</Link>
      <PageHeader title={i.name} eyebrow={`${i.sku} · ${categoryLabel(i.category)}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StockStatusBadge status={i.status} />{i.valuation === 'EXPENSED' && <Badge tone="neutral">Expensed supply · quantity only</Badge>}{i.vendor && <span>Supplier: <Link className="text-accent-strong hover:underline" to={`/vendors/${i.vendor.id}`}>{i.vendor.name}</Link></span>}</span>}
        actions={
          <span className="flex flex-wrap gap-2">
            <Button icon={<ClipboardCheck className="size-4" />} onClick={() => setDialog('count')}>Count</Button>
            <Button icon={<History className="size-4" />} onClick={() => setDialog('other')}>Other transaction</Button>
            <Button variant="primary" icon={<PackageMinus className="size-4" />} onClick={() => setDialog('usage')}>Record usage</Button>
          </span>
        } />
      {i.valuation === 'EXPENSED' && <div className="mb-4"><LearnPanel topic="expensedSupplies" /></div>}
      <Card>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <SummaryStat label="On hand">{qty(i.onHand)} {i.unit}</SummaryStat>
          <SummaryStat label="On order">{qty(i.onOrder)} {i.unit}</SummaryStat>
          <SummaryStat label="Reorder point / par">{qty(i.reorderPoint)} / {qty(i.parLevel)}</SummaryStat>
          <SummaryStat label={<span className="inline-flex items-center gap-1">Weighted-average cost <LearnTip topic="inventoryValuation" /></span>}>{unitCost(i.unitCostCents)} / {i.unit}</SummaryStat>
          <SummaryStat label="Value">{i.valuation === 'ASSET' ? <Money cents={i.valueCents} /> : '—'}</SummaryStat>
          <SummaryStat label="Bought as">{i.purchaseItem ? `${i.purchaseItem.unit} of ${qty(i.packSize)} ${i.unit} @ ${unitCost(i.purchaseItem.unitPriceCents)}` : '—'}</SummaryStat>
        </dl>
      </Card>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="By location" flush>
          <ul className="divide-y divide-line text-sm">
            {i.balances.map((b) => <li key={b.locationId} className="flex justify-between px-4 py-2"><span>{b.name}{b.locationId === i.defaultLocationId && <span className="ml-1.5 text-xs text-ink-muted">(receives here)</span>}</span><span className="tabular">{qty(b.qty)} {i.unit}</span></li>)}
          </ul>
        </Card>
        <Card title="On order" flush>
          {i.openOrders.length === 0 ? <p className="px-4 py-3 text-sm text-ink-muted">Nothing on order.</p> : (
            <ul className="divide-y divide-line text-sm">
              {i.openOrders.map((o) => <li key={o.poId} className="flex justify-between px-4 py-2"><Link to={`/vendors/orders/${o.poId}`} className="tabular text-accent-strong hover:underline">{o.poNumber}</Link><span className="text-ink-muted">{qty(o.units)} {i.unit} · due {formatDay(o.expectedDate, 'short')}</span></li>)}
            </ul>
          )}
        </Card>
        <Card title="Accounting">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Held in</dt><dd>{i.valuation === 'ASSET' ? '1200 Inventory' : 'Not capitalized'}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">{i.valuation === 'ASSET' ? 'Usage posts to' : 'Purchases post to'}</dt><dd>{i.cogsAccount ? `${i.cogsAccount.code} ${i.cogsAccount.name}` : '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Write-offs post to</dt><dd>{i.valuation === 'ASSET' ? '5050 Shrinkage & Spoilage' : '—'}</dd></div>
            {i.shelfLifeDays && <div className="flex justify-between"><dt className="text-ink-muted">Shelf life</dt><dd>{i.shelfLifeDays} days</dd></div>}
          </dl>
        </Card>
      </div>
      <Card className="mt-5" flush>
        <div className="border-b border-line px-4 py-2.5">
          <Segmented label="Item history" value={view} onChange={setView} options={[{ value: 'history', label: `All movements (${i.history.length})` }, { value: 'purchases', label: `Purchases (${i.purchases.length})` }]} />
        </div>
        <DataTable caption="Stock movements" rows={rows} rowKey={(m) => m.id} dense columns={[
          { key: 'd', header: 'Date', cell: (m) => formatDay(m.date, 'short') },
          { key: 't', header: 'Type', cell: (m) => <TxnTypeBadge type={m.type} /> },
          { key: 'm', header: 'Detail', cell: (m) => <span className="block max-w-xs truncate text-ink-muted" title={m.memo}>{m.reason && m.reason !== m.memo ? `${m.reason}. ` : ''}{m.memo}{m.countedQty !== null && <span className="block text-xs">Counted {m.countedQty} vs {m.expectedQty} expected{m.reviewedAt ? ` · reviewed: ${m.reviewedNote}` : ' · not yet reviewed'}</span>}</span> },
          { key: 'l', header: 'Location', cell: (m) => <span className="text-ink-muted">{m.location}</span> },
          { key: 'q', header: 'Qty', numeric: true, cell: (m) => <QtyDelta value={m.qtyDelta} /> },
          { key: 'v', header: 'Value', numeric: true, cell: (m) => (m.valueDeltaCents ? <Money cents={m.valueDeltaCents} signed /> : '—') },
          { key: 'a', header: 'Balance', numeric: true, cell: (m) => <span>{qty(m.qtyAfter)}{i.valuation === 'ASSET' && <span className="block text-xs text-ink-muted"><Money cents={m.valueAfterCents} /></span>}</span> },
          { key: 'e', header: 'Entry', cell: (m) => (m.entry ? <EntryLink id={m.entry.id} number={entryLabel(m.entry.entryNumber)} /> : <span className="text-ink-subtle">—</span>) },
        ]} />
      </Card>
      {dialog === 'usage' && <TransactionDialog item={i} onClose={() => setDialog(null)} />}
      {dialog === 'other' && <TransactionDialog item={i} initialType="DAMAGE" onClose={() => setDialog(null)} />}
      {dialog === 'count' && <CountDialog item={i} onClose={() => setDialog(null)} />}
    </>
  );
}

// ── Transaction history ────────────────────────────────────────────────────

const TYPES = Object.keys(TXN_META) as TxnType[];

export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  const txns = useStockTransactions({ type: type || undefined, limit: 200 });
  const [open, setOpen] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  return (
    <>
      <PageHeader title="Stock transactions" subtitle="Every receipt, usage, write-off, count and transfer, with its journal entry"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setRecording(true)}>Record stock</Button>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <SelectInput aria-label="Type" className="w-auto" value={type} onChange={(e) => { const n = new URLSearchParams(params); if (e.target.value) n.set('type', e.target.value); else n.delete('type'); setParams(n, { replace: true }); }}>
            <option value="">All types</option>{TYPES.map((t) => <option key={t} value={t}>{TXN_META[t].label}</option>)}
          </SelectInput>
          <LearnTip topic="cogs" />
        </div>
        <QueryState query={txns} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={History} compact title="No transactions" />}>
          {(rows) => (
            <DataTable caption="Stock transactions" rows={rows} rowKey={(t) => t.id} columns={[
              { key: 'd', header: 'Date', cell: (t) => formatDay(t.date, 'short') },
              { key: 'n', header: 'Number', cell: (t) => <button type="button" className="tabular font-medium text-accent-strong hover:underline" onClick={() => setOpen(t.id)}>{t.number}</button> },
              { key: 't', header: 'Type', cell: (t) => <TxnTypeBadge type={t.type} /> },
              { key: 'm', header: 'Memo', cell: (t) => <span className="block max-w-md truncate" title={t.memo}>{t.memo}<span className="block text-xs text-ink-muted">{t.itemCount} item{t.itemCount === 1 ? '' : 's'}: {t.itemNames.join(', ')}{t.itemCount > 3 ? '…' : ''}</span></span> },
              { key: 'b', header: 'By', cell: (t) => <span className="text-ink-muted">{t.by ?? '—'}</span> },
              { key: 'v', header: 'Value', numeric: true, cell: (t) => (t.valueCents ? <Money cents={t.valueCents} signed /> : '—') },
              { key: 'e', header: 'Entry', cell: (t) => (t.entry ? <EntryLink id={t.entry.id} number={entryLabel(t.entry.entryNumber)} /> : <span className="text-xs text-ink-subtle">{t.type === 'RECEIPT' ? 'on invoice approval' : '—'}</span>) },
            ]} />
          )}
        </QueryState>
      </Card>
      {open && <TransactionDetailDialog id={open} onClose={() => setOpen(null)} />}
      {recording && <TransactionDialog onClose={() => setRecording(false)} />}
    </>
  );
}

function TransactionDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useStockTransaction(id);
  const t = q.data;
  return (
    <Dialog open onClose={onClose} size="lg" title={t ? `${t.number} · ${TXN_META[t.type].label}` : 'Transaction'} description={t ? `${formatDay(t.date)} · ${t.memo}` : undefined}
      footer={<Button onClick={onClose}>Close</Button>}>
      {!t ? <Spinner /> : (
        <>
          <DataTable caption="Lines" rows={t.movements} rowKey={(m) => m.id} dense columns={[
            { key: 'i', header: 'Item', cell: (m) => <ItemLink id={m.item.id} name={m.item.name} sku={m.item.sku} /> },
            { key: 'l', header: 'Location', cell: (m) => m.location },
            { key: 'q', header: 'Qty', numeric: true, cell: (m) => <QtyDelta value={m.qtyDelta} unit={m.item.unit} /> },
            { key: 'c', header: 'Unit cost', numeric: true, cell: (m) => (m.unitCostCents ? unitCost(m.unitCostCents) : '—') },
            { key: 'v', header: 'Value', numeric: true, cell: (m) => (m.valueDeltaCents ? <Money cents={m.valueDeltaCents} signed /> : '—') },
          ]} />
          {t.journal.length > 0 && (
            <>
              <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Journal entry {t.entry && <EntryLink id={t.entry.id} number={entryLabel(t.entry.entryNumber)} />}</h3>
              <table className="mt-1 w-full text-sm">
                <tbody>{t.journal.map((l, k) => <tr key={k} className="border-b border-line"><td className="py-1">{l.code} {l.name}</td><td className="py-1 text-right tabular">{l.debitCents ? <Money cents={l.debitCents} /> : ''}</td><td className="py-1 text-right tabular">{l.creditCents ? <Money cents={l.creditCents} /> : ''}</td></tr>)}</tbody>
              </table>
            </>
          )}
          {t.purchaseOrder && <p className="mt-3 text-sm text-ink-muted"><ShoppingCart className="mr-1 inline size-3.5" aria-hidden />From goods receipt {t.purchaseOrder.receiptNumber} on <Link to={`/vendors/orders/${t.purchaseOrder.id}`} className="text-accent-strong hover:underline">{t.purchaseOrder.poNumber}</Link>. The ledger records the cost when the vendor invoice is approved.</p>}
          {t.bill && <p className="mt-2 text-sm text-ink-muted">Invoice <Link to={`/vendors/invoices/${t.bill.id}`} className="text-accent-strong hover:underline">{t.bill.billNumber}</Link></p>}
        </>
      )}
    </Dialog>
  );
}
