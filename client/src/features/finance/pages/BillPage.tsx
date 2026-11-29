import { zodResolver } from '@hookform/resolvers/zod';
import { billSchema, type BillFormInput } from '@ember/shared';
import { ArrowLeft, Ban, CheckCircle2, CreditCard, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import type { z } from 'zod';
import { DataTable } from '@/components/data/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { Field, MoneyInput, SelectInput, TextInput } from '@/components/ui/Fields';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBill, useFinanceMutation, useVendorOptions } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay, humanize } from '@/utils/format';
import { AccountSelect } from '../components/AccountSelect';
import { DueText, EntryLink, MutationError, SummaryStat, useBusinessDate } from '../components/common';
import { PaymentDialog } from '../components/PaymentDialog';
import type { BillDetail } from '../types';

export function BillPage() {
  const { id } = useParams();
  const bill = useBill(id === 'new' ? undefined : id);
  if (!id || id === 'new') return <BillForm />;
  if (bill.isPending) return <Card><Skeleton className="h-48 w-full" /></Card>;
  if (bill.isError) return <ErrorMessage error={bill.error} onRetry={() => bill.refetch()} />;
  return bill.data.status === 'DRAFT' ? <BillDraft bill={bill.data} /> : <BillView bill={bill.data} />;
}

function Header({ title, status, isOverdue }: { title: string; status?: string; isOverdue?: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Link to="/finance/payables" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Payables</Link>
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      {status && <StatusBadge status={status} />}
      {isOverdue && <StatusBadge status="OVERDUE" />}
    </div>
  );
}

function BillDraft({ bill }: { bill: BillDetail }) {
  const navigate = useNavigate();
  const approve = useFinanceMutation(() => financeService.approveBill(bill.id));
  return (
    <>
      {bill.purchaseOrder ? (
        <Card>
          <p className="text-sm text-ink">This invoice is matched to purchase order <Link to={`/vendors/orders/${bill.purchaseOrder.id}`} className="font-medium text-accent-strong hover:underline">{bill.purchaseOrder.poNumber}</Link>, so its lines are edited in Procurement.</p>
          <Link to={`/vendors/invoices/${bill.id}`} className="mt-1 inline-block text-sm font-medium text-accent-strong hover:underline">Open the three-way match →</Link>
        </Card>
      ) : <BillForm existing={bill} />}
      {bill.matchStatus === 'EXCEPTION' && (
        <div role="alert" className="mt-4 rounded-md bg-critical-soft px-3 py-2 text-sm text-critical">
          <p className="font-medium">On hold: this invoice failed the three-way match and can’t be approved yet.</p>
          <ul className="mt-1 list-disc pl-5 text-xs">{bill.openMatchIssues.map((i, n) => <li key={n}>{i.message}</li>)}</ul>
          <Link to={`/vendors/invoices/${bill.id}`} className="mt-1 inline-block text-xs font-medium underline">Review in Procurement</Link>
        </div>
      )}
      <Card className="mt-4" title="Approve for payment" description="Approval posts the expense to the ledger on the invoice date and adds the bill to accounts payable.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">Total <Money cents={bill.amountCents} strong className="text-ink" /> · due {formatDay(bill.dueDate)}</p>
          <Button variant="primary" icon={<CheckCircle2 className="size-4" />} loading={approve.isPending} onClick={async () => { await approve.mutateAsync(undefined); navigate(`/finance/payables/${bill.id}`, { replace: true }); }}>
            Approve &amp; post
          </Button>
        </div>
        <div className="mt-2"><MutationError error={approve.error} /></div>
      </Card>
    </>
  );
}

function BillForm({ existing }: { existing?: BillDetail }) {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const vendors = useVendorOptions();
  const form = useForm<z.input<typeof billSchema>, unknown, BillFormInput>({
    resolver: zodResolver(billSchema),
    defaultValues: existing
      ? {
          vendorId: existing.vendor.id, billNumber: existing.billNumber, issueDate: existing.issueDate, dueDate: existing.dueDate,
          description: existing.description, memo: existing.memo ?? '', lines: existing.lines.map((l) => ({ accountId: l.accountId, description: l.description, amountCents: l.amountCents })),
        }
      : { vendorId: '', billNumber: '', issueDate: today, dueDate: null, description: '', memo: '', lines: [{ accountId: '', description: '', amountCents: 0 }] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'lines' });
  const lines = useWatch({ control: form.control, name: 'lines' }) ?? [];
  const total = lines.reduce((s, l) => s + (l?.amountCents ?? 0), 0);
  const save = useFinanceMutation((input: BillFormInput) => (existing ? financeService.updateBill(existing.id, input) : financeService.createBill(input)));
  const del = useFinanceMutation(() => financeService.deleteBill(existing!.id));
  const e = form.formState.errors;

  return (
    <form onSubmit={form.handleSubmit(async (input) => {
      const saved = await save.mutateAsync({ ...input, dueDate: input.dueDate || null });
      navigate(`/finance/payables/${saved.id}`, { replace: true });
    })}>
      <Header title={existing ? `${existing.vendor.name} · ${existing.billNumber}` : 'Enter vendor bill'} status={existing ? 'DRAFT' : undefined} />
      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Vendor" error={e.vendorId?.message} className="md:col-span-2" htmlFor="bill-vendor">
            <SelectInput id="bill-vendor" {...form.register('vendorId')} invalid={Boolean(e.vendorId)}>
              <option value="">Choose vendor…</option>
              {vendors.data?.filter((v) => v.status === 'ACTIVE' || v.id === existing?.vendor.id).map((v) => <option key={v.id} value={v.id}>{v.name} · {humanize(v.paymentTerms)}</option>)}
            </SelectInput>
          </Field>
          <Field label="Vendor invoice #" error={e.billNumber?.message} htmlFor="bill-num"><TextInput id="bill-num" {...form.register('billNumber')} invalid={Boolean(e.billNumber)} /></Field>
          <Field label="Invoice date" error={e.issueDate?.message} htmlFor="bill-date"><TextInput id="bill-date" type="date" {...form.register('issueDate')} /></Field>
          <Field label="Description" error={e.description?.message} className="md:col-span-3" htmlFor="bill-desc"><TextInput id="bill-desc" {...form.register('description')} invalid={Boolean(e.description)} /></Field>
          <Field label="Due date" hint="Defaults to the vendor's terms" error={e.dueDate?.message} htmlFor="bill-due"><TextInput id="bill-due" type="date" {...form.register('dueDate')} /></Field>
        </div>

        <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-subtle">Line items</h3>
        <div className="space-y-2">
          {fields.map((f, i) => (
            <div key={f.id} className="grid gap-2 sm:grid-cols-[1.2fr_1fr_9rem_2rem]">
              <AccountSelect aria-label={`Line ${i + 1} account`} {...form.register(`lines.${i}.accountId`)} invalid={Boolean(e.lines?.[i]?.accountId)}
                filter={(a) => a.type === 'EXPENSE' || (a.type === 'ASSET' && !['CASH', 'RECEIVABLE', 'CONTRA_ASSET'].includes(a.subtype ?? ''))} />
              <TextInput aria-label={`Line ${i + 1} description`} placeholder="Description" {...form.register(`lines.${i}.description`)} invalid={Boolean(e.lines?.[i]?.description)} />
              <Controller control={form.control} name={`lines.${i}.amountCents`} render={({ field }) => (
                <MoneyInput aria-label={`Line ${i + 1} amount`} value={field.value} onChange={field.onChange} invalid={Boolean(e.lines?.[i]?.amountCents)} />
              )} />
              <button type="button" onClick={() => remove(i)} disabled={fields.length === 1} className="rounded p-1 text-ink-subtle hover:text-critical disabled:opacity-30" aria-label={`Remove line ${i + 1}`}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => append({ accountId: '', description: '', amountCents: 0 })}>Add line</Button>
          <p className="text-sm text-ink-muted">Bill total <Money cents={total} strong className="ml-1 text-ink" /></p>
        </div>
        <div className="mt-3"><MutationError error={save.error ?? del.error} /></div>
        <div className="mt-4 flex justify-end gap-2 border-t border-line pt-3">
          {existing && <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={async () => { await del.mutateAsync(undefined); navigate('/finance/payables'); }}>Delete draft</Button>}
          <Button type="submit" variant={existing ? 'secondary' : 'primary'} loading={save.isPending}>{existing ? 'Save changes' : 'Save as draft'}</Button>
        </div>
      </Card>
    </form>
  );
}

function BillView({ bill }: { bill: BillDetail }) {
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const voidBill = useFinanceMutation(() => financeService.voidBill(bill.id, reason));
  const open = bill.status === 'OPEN' || bill.status === 'PARTIAL';

  return (
    <>
      <Header title={`${bill.vendor.name} · ${bill.billNumber}`} status={bill.status} isOverdue={bill.isOverdue} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <SummaryStat label="Amount"><Money cents={bill.amountCents} /></SummaryStat>
              <SummaryStat label="Paid"><Money cents={bill.paidCents} /></SummaryStat>
              <SummaryStat label="Balance" tone={bill.isOverdue ? 'critical' : undefined}><Money cents={bill.balanceCents} /></SummaryStat>
              <div><dt className="text-xs text-ink-muted">Due</dt><dd className="mt-0.5 text-sm"><DueText {...bill} /></dd></div>
            </dl>
            <p className="mt-3 text-sm text-ink-muted">{bill.description} · dated {formatDay(bill.issueDate)} · terms {humanize(bill.vendor.paymentTerms)}</p>
          </Card>
          <Card title="Line items" flush>
            <DataTable caption="Bill lines" rows={bill.lines} rowKey={(l) => l.id} columns={[
              { key: 'a', header: 'Account', cell: (l) => <span><span className="tabular text-ink-muted">{l.accountCode}</span> {l.accountName}</span> },
              { key: 'd', header: 'Description' },
              { key: 'm', header: 'Amount', numeric: true, cell: (l) => <Money cents={l.amountCents} /> },
            ]} />
          </Card>
          <Card title="Payments" flush>
            <DataTable caption="Payments" rows={bill.payments} rowKey={(p) => p.id}
              empty={<p className="px-4 py-3 text-sm text-ink-muted">No payments recorded.</p>}
              columns={[
                { key: 'd', header: 'Date', cell: (p) => formatDay(p.date) },
                { key: 'm', header: 'Method', cell: (p) => `${p.method}${p.reference ? ` · ${p.reference}` : ''}` },
                { key: 'e', header: 'Entry', cell: (p) => { const e = bill.entries.find((x) => x.id === p.entryId); return e ? <EntryLink id={e.id} number={e.number} /> : null; } },
                { key: 'a', header: 'Amount', numeric: true, cell: (p) => <Money cents={p.amountCents} /> },
              ]} />
          </Card>
        </div>
        <div className="space-y-5">
          <Card title="Actions">
            <div className="flex flex-wrap gap-2">
              {open && <Button variant="primary" icon={<CreditCard className="size-4" />} onClick={() => setPaying(true)}>Record payment</Button>}
              {open && bill.paidCents === 0 && <Button variant="danger" icon={<Ban className="size-4" />} onClick={() => setVoiding(true)}>Void</Button>}
              {!open && <p className="text-sm text-ink-muted">{bill.status === 'PAID' ? `Paid in full on ${formatDay(bill.paidOn!)}.` : 'This bill is void.'}</p>}
            </div>
          </Card>
          <Card title="Ledger entries">
            <ul className="space-y-1.5 text-sm">
              {bill.entries.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <EntryLink id={e.id} number={e.number} />
                  <span className="truncate text-right text-xs text-ink-muted">{formatDay(e.date)}</span>
                </li>
              ))}
            </ul>
            {bill.approvedBy && <p className="mt-3 text-xs text-ink-subtle">Approved by {bill.approvedBy}</p>}
            {bill.purchaseOrder && <p className="mt-1 text-xs text-ink-subtle">Matched to <Link to={`/vendors/invoices/${bill.id}`} className="text-accent-strong hover:underline">{bill.purchaseOrder.poNumber}</Link> ({bill.matchStatus === 'OVERRIDDEN' ? 'differences accepted' : bill.matchStatus.toLowerCase()})</p>}
          </Card>
        </div>
      </div>
      {paying && (
        <PaymentDialog open onClose={() => setPaying(false)} title={`Pay ${bill.vendor.name}`} balanceCents={bill.balanceCents} direction="out"
          submit={(input) => financeService.payBill(bill.id, input)} />
      )}
      <Dialog open={voiding} onClose={() => setVoiding(false)} title={`Void ${bill.billNumber}`} description="Posts a reversal of the bill's expense entry. The bill stays on file as void."
        footer={<><Button onClick={() => setVoiding(false)}>Cancel</Button><Button variant="danger" loading={voidBill.isPending} disabled={reason.trim().length < 3} onClick={async () => { await voidBill.mutateAsync(undefined); setVoiding(false); }}>Void bill</Button></>}>
        <Field label="Reason" htmlFor="void-reason"><TextInput id="void-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Duplicate invoice" /></Field>
        <div className="mt-2"><MutationError error={voidBill.error} /></div>
      </Dialog>
    </>
  );
}
