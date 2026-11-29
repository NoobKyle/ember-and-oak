import { AlertTriangle, Banknote, Gauge } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel, LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useProcurementMutation, useVendorPayments, useVendorPerformance } from '@/hooks/useProcurement';
import { procurementService } from '@/services/procurementService';
import { formatDay } from '@/utils/format';
import { EntryLink, MutationError, SummaryStat, useBusinessDate } from '@/features/finance/components/common';
import { categoryLabel, InvoiceLink, ISSUE_META, termsLabel, VendorLink } from '../components/common';
import type { BillSummary, IssueType } from '../types';
import { PayDialog } from '../components/PayDialog';

// ── Payments ──────────────────────────────────────────────────────────────

export function VendorPaymentsPage() {
  const q = useVendorPayments();
  const [view, setView] = useState<'overdue' | 'upcoming' | 'outstanding' | 'history'>('overdue');
  const [selected, setSelected] = useState<string[]>([]);
  const [paying, setPaying] = useState<BillSummary | null>(null);
  const [batch, setBatch] = useState(false);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96 w-full" />;
  const d = q.data;
  const rows = view === 'history' ? [] : d[view];
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const selectedBills = d.outstanding.filter((b) => selected.includes(b.id));

  return (
    <>
      <PageHeader title="Vendor payments" subtitle="Steps 9–10: pay approved invoices; each payment posts to the ledger"
        actions={<Button variant="primary" icon={<Banknote className="size-4" />} disabled={!selected.length} onClick={() => setBatch(true)}>Pay selected ({selected.length})</Button>} />
      <div className="mb-4"><LearnPanel topic="payablesProcess" /></div>
      <Card>
        <dl className="grid grid-cols-3 gap-4">
          <SummaryStat label="Outstanding"><Money cents={d.totals.outstandingCents} /></SummaryStat>
          <SummaryStat label="Overdue" tone={d.totals.overdueCents ? 'critical' : undefined}><Money cents={d.totals.overdueCents} /></SummaryStat>
          <SummaryStat label="Due in 14 days"><Money cents={d.totals.upcomingCents} /></SummaryStat>
        </dl>
      </Card>
      <Card className="mt-5" flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="View" value={view} onChange={setView} options={[
            { value: 'overdue', label: `Overdue (${d.overdue.length})` }, { value: 'upcoming', label: `Upcoming (${d.upcoming.length})` },
            { value: 'outstanding', label: `All outstanding (${d.outstanding.length})` }, { value: 'history', label: 'Payment history' },
          ]} />
          <LearnTip topic="paymentTerms" />
        </div>
        {view === 'history' ? (
          <DataTable caption="Payment history" rows={d.history} rowKey={(p) => p.id} columns={[
            { key: 'd', header: 'Paid', cell: (p) => formatDay(p.date) },
            { key: 'v', header: 'Vendor', cell: (p) => <VendorLink {...p.vendor} /> },
            { key: 'b', header: 'Invoice', cell: (p) => <InvoiceLink id={p.bill.id} billNumber={p.bill.billNumber} /> },
            { key: 't', header: 'Terms', cell: (p) => termsLabel(p.vendor.paymentTerms) },
            { key: 'm', header: 'Method', cell: (p) => p.method },
            { key: 'a', header: 'Amount', numeric: true, cell: (p) => <Money cents={p.amountCents} /> },
            { key: 'e', header: 'Entry', cell: (p) => <EntryLink {...p.entry} /> },
          ]} />
        ) : (
          <DataTable caption="Invoices to pay" rows={rows} rowKey={(b) => b.id} empty={<EmptyState icon={Banknote} compact title="Nothing in this view" />} columns={[
            { key: 'x', header: '', cell: (b) => <input type="checkbox" className="accent-accent" aria-label={`Select ${b.billNumber}`} checked={selected.includes(b.id)} onChange={() => toggle(b.id)} /> },
            { key: 'v', header: 'Vendor', cell: (b) => <VendorLink {...b.vendor} /> },
            { key: 'b', header: 'Invoice', cell: (b) => <InvoiceLink {...b} /> },
            { key: 't', header: 'Terms', cell: (b) => termsLabel(b.vendor.paymentTerms) },
            { key: 'd', header: 'Due', cell: (b) => <span className={b.isOverdue ? 'font-medium text-critical' : ''}>{formatDay(b.dueDate)}{b.isOverdue && <span className="block text-[11px]">{b.daysPastDue} days overdue</span>}</span> },
            { key: 'a', header: 'Balance', numeric: true, cell: (b) => <Money cents={b.balanceCents} /> },
            { key: 's', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
            { key: 'p', header: '', cell: (b) => <Button className="h-7 text-xs" onClick={() => setPaying(b)}>Pay</Button> },
          ]} />
        )}
      </Card>
      {paying && <PayDialog inv={paying} onClose={() => setPaying(null)} />}
      {batch && <BatchDialog bills={selectedBills} onClose={(done) => { setBatch(false); if (done) setSelected([]); }} />}
    </>
  );
}

function BatchDialog({ bills, onClose }: { bills: BillSummary[]; onClose: (done: boolean) => void }) {
  const today = useBusinessDate();
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState('ACH');
  const run = useProcurementMutation(() => procurementService.batchPay({ date, method, billIds: bills.map((b) => b.id) }));
  const total = bills.reduce((s, b) => s + b.balanceCents, 0);
  return (
    <Dialog open onClose={() => onClose(false)} title={`Pay ${bills.length} invoice${bills.length === 1 ? '' : 's'}`} description="Each invoice is paid in full and gets its own journal entry (Dr AP / Cr checking)."
      footer={<><Button onClick={() => onClose(false)}>Cancel</Button><Button variant="primary" loading={run.isPending} onClick={async () => { await run.mutateAsync(undefined); onClose(true); }}>Pay <Money cents={total} /></Button></>}>
      <ul className="space-y-1 text-sm">
        {bills.map((b) => <li key={b.id} className="flex justify-between gap-2"><span>{b.vendor.name} <span className="tabular text-ink-muted">{b.billNumber}</span></span><Money cents={b.balanceCents} /></li>)}
      </ul>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Payment date" htmlFor="bp-date"><TextInput id="bp-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Method" htmlFor="bp-method"><SelectInput id="bp-method" value={method} onChange={(e) => setMethod(e.target.value)}><option value="ACH">ACH</option><option value="CHECK">Check</option></SelectInput></Field>
      </div>
      <div className="mt-2"><MutationError error={run.error} /></div>
    </Dialog>
  );
}

// ── Performance ───────────────────────────────────────────────────────────

export function VendorPerformancePage() {
  const q = useVendorPerformance();
  const [scope, setScope] = useState<'po' | 'all'>('po');
  return (
    <>
      <PageHeader title="Vendor performance" subtitle={q.data ? `Spend from ${formatDay(q.data.from)} to ${formatDay(q.data.businessDate)}; deliveries since purchase orders began (Sept 2026)` : 'Scorecard'} />
      <div className="mb-4"><LearnPanel topic="vendorManagement" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Vendors" value={scope} onChange={setScope} options={[{ value: 'po', label: 'Goods suppliers (PO)' }, { value: 'all', label: 'All vendors' }]} />
          <LearnTip topic="concentration" />
        </div>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.rows.length === 0} empty={<EmptyState icon={Gauge} compact title="No vendors" />}>
          {(d) => (
            <DataTable caption="Vendor scorecard" rows={d.rows.filter((r) => scope === 'all' || r.requiresPo)} rowKey={(r) => r.id} columns={[
              { key: 'n', header: 'Vendor', cell: (r) => <span><VendorLink id={r.id} name={r.name} /><span className="block text-xs text-ink-muted">{categoryLabel(r.category)}</span></span> },
              { key: 's', header: 'Spend (12 mo)', numeric: true, cell: (r) => <span><Money cents={r.spend12mCents} decimals={false} /><span className="block text-xs text-ink-muted">total <Money cents={r.spendLifetimeCents} decimals={false} /></span></span> },
              { key: 'h', header: 'Share', numeric: true, cell: (r) => {
                const share = scope === 'po' ? r.supplierSharePct ?? 0 : r.sharePct;
                return <span className={share > 30 ? 'inline-flex items-center gap-1 font-semibold text-warning' : ''}>{share > 30 && <AlertTriangle className="size-3.5" aria-hidden />}{share.toFixed(1)}%</span>;
              } },
              { key: 'p', header: 'POs', numeric: true, cell: (r) => r.purchaseOrders || '—' },
              { key: 'l', header: 'Avg lead time', numeric: true, cell: (r) => (r.avgLeadDays !== null ? `${r.avgLeadDays} d` : '—') },
              { key: 'o', header: 'On time', numeric: true, cell: (r) => (r.onTimePct !== null ? <span className={r.onTimePct < 90 ? 'font-medium text-warning' : 'text-good'}>{r.onTimePct}%</span> : '—') },
              { key: 'x', header: 'Late', numeric: true, cell: (r) => (r.lateDeliveries ? <span className="font-medium text-critical">{r.lateDeliveries}</span> : r.deliveries ? 0 : '—') },
              { key: 'd', header: 'Invoice discrepancies', cell: (r) => (r.discrepancies ? (
                <span className="flex flex-wrap gap-1">
                  {(Object.entries(r.discrepanciesByType) as Array<[IssueType, number]>).map(([t, n]) => <Badge key={t} tone="serious">{ISSUE_META[t].label} × {n}</Badge>)}
                  {r.openDiscrepancies > 0 && <span className="text-xs text-critical">{r.openDiscrepancies} open</span>}
                </span>
              ) : <span className="text-ink-subtle">None</span>) },
              { key: 'c', header: 'Contract ends', cell: (r) => (r.contractEndDate ? <span className={r.contractDaysLeft !== null && r.contractDaysLeft <= 60 ? 'font-medium text-warning' : ''}>{formatDay(r.contractEndDate, 'short')}<span className="block text-xs text-ink-muted">{r.contractDaysLeft} days</span></span> : <span className="text-ink-subtle">{r.contractStatus === 'MONTH_TO_MONTH' ? 'Month-to-month' : '—'}</span>) },
              { key: 't', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
          )}
        </QueryState>
      </Card>
    </>
  );
}
