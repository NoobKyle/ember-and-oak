import { zodResolver } from '@hookform/resolvers/zod';
import { applyRateBps, invoiceSchema, multiplyQuantity, type InvoiceFormInput } from '@ember/shared';
import { ArrowLeft, Ban, HandCoins, Plus, Send, Trash2 } from 'lucide-react';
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
import { useCustomers, useFinanceMutation, useInvoice } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay, humanize } from '@/utils/format';
import { formatQuantity, parseQuantity } from '@/utils/moneyInput';
import { AccountSelect } from '../components/AccountSelect';
import { DueText, EntryLink, MutationError, SummaryStat, useBusinessDate } from '../components/common';
import { PaymentDialog } from '../components/PaymentDialog';
import type { InvoiceDetail } from '../types';

const TAX_BPS = 825; // Dallas combined rate, matches the server

export function InvoicePage() {
  const { id } = useParams();
  const invoice = useInvoice(id === 'new' ? undefined : id);
  if (!id || id === 'new') return <InvoiceForm />;
  if (invoice.isPending) return <Card><Skeleton className="h-48 w-full" /></Card>;
  if (invoice.isError) return <ErrorMessage error={invoice.error} onRetry={() => invoice.refetch()} />;
  return <InvoiceView invoice={invoice.data} />;
}

function Header({ title, status, isOverdue }: { title: string; status?: string; isOverdue?: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Link to="/finance/receivables" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Receivables</Link>
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      {status && <StatusBadge status={status} />}
      {isOverdue && <StatusBadge status="OVERDUE" />}
    </div>
  );
}

function InvoiceForm() {
  const navigate = useNavigate();
  const today = useBusinessDate();
  const customers = useCustomers();
  const form = useForm<z.input<typeof invoiceSchema>, unknown, InvoiceFormInput>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { customerId: '', issueDate: today, description: '', lines: [{ accountId: '', description: '', quantityMilli: 1000, unitPriceCents: 0, taxable: true }] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'lines' });
  const lines = useWatch({ control: form.control, name: 'lines' }) ?? [];
  const priced = lines.map((l) => multiplyQuantity(l?.unitPriceCents ?? 0, l?.quantityMilli ?? 0));
  const subtotal = priced.reduce((s, v) => s + v, 0);
  const tax = applyRateBps(lines.reduce((s, l, i) => s + (l?.taxable ? priced[i]! : 0), 0), TAX_BPS);
  const create = useFinanceMutation((input: InvoiceFormInput) => financeService.createInvoice(input));
  const e = form.formState.errors;

  return (
    <form onSubmit={form.handleSubmit(async (input) => { const inv = await create.mutateAsync(input); navigate(`/finance/receivables/${inv.id}`, { replace: true }); })}>
      <Header title="New invoice" />
      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Customer" error={e.customerId?.message} className="md:col-span-2" htmlFor="inv-cust">
            <SelectInput id="inv-cust" {...form.register('customerId')} invalid={Boolean(e.customerId)}>
              <option value="">Choose customer…</option>
              {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name} · {humanize(c.paymentTerms)}</option>)}
            </SelectInput>
          </Field>
          <Field label="Invoice date" htmlFor="inv-date"><TextInput id="inv-date" type="date" {...form.register('issueDate')} /></Field>
          <Field label="Invoice # (optional)" hint="Assigned automatically if blank" htmlFor="inv-num"><TextInput id="inv-num" {...form.register('invoiceNumber')} /></Field>
          <Field label="Description" error={e.description?.message} className="md:col-span-4" htmlFor="inv-desc"><TextInput id="inv-desc" placeholder="e.g. Catering, week of Nov 23" {...form.register('description')} /></Field>
        </div>
        <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-subtle">Line items</h3>
        <div className="space-y-2">
          {fields.map((f, i) => (
            <div key={f.id} className="grid items-center gap-2 sm:grid-cols-[1fr_1.2fr_5rem_8rem_5rem_7rem_2rem]">
              <AccountSelect aria-label={`Line ${i + 1} revenue account`} {...form.register(`lines.${i}.accountId`)} filter={(a) => a.type === 'REVENUE'} invalid={Boolean(e.lines?.[i]?.accountId)} />
              <TextInput aria-label={`Line ${i + 1} description`} placeholder="Description" {...form.register(`lines.${i}.description`)} />
              <Controller control={form.control} name={`lines.${i}.quantityMilli`} render={({ field }) => (
                <TextInput aria-label={`Line ${i + 1} quantity`} defaultValue={formatQuantity(field.value ?? 1000)} className="text-right" onChange={(ev) => { const q = parseQuantity(ev.target.value); if (q) field.onChange(q); }} />
              )} />
              <Controller control={form.control} name={`lines.${i}.unitPriceCents`} render={({ field }) => (
                <MoneyInput aria-label={`Line ${i + 1} unit price`} value={field.value} onChange={field.onChange} />
              )} />
              <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted"><input type="checkbox" className="accent-accent" {...form.register(`lines.${i}.taxable`)} /> Taxable</label>
              <Money cents={priced[i] ?? 0} className="text-right text-sm" />
              <button type="button" onClick={() => remove(i)} disabled={fields.length === 1} className="rounded p-1 text-ink-subtle hover:text-critical disabled:opacity-30" aria-label={`Remove line ${i + 1}`}><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => append({ accountId: '', description: '', quantityMilli: 1000, unitPriceCents: 0, taxable: true })}>Add line</Button>
          <dl className="w-56 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd><Money cents={subtotal} /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Sales tax 8.25%</dt><dd><Money cents={tax} /></dd></div>
            <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd><Money cents={subtotal + tax} /></dd></div>
          </dl>
        </div>
        <div className="mt-3"><MutationError error={create.error} /></div>
        <div className="mt-4 flex justify-end border-t border-line pt-3">
          <Button type="submit" variant="primary" loading={create.isPending}>Save draft</Button>
        </div>
      </Card>
    </form>
  );
}

function InvoiceView({ invoice }: { invoice: InvoiceDetail }) {
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const issue = useFinanceMutation(() => financeService.issueInvoice(invoice.id));
  const voidInv = useFinanceMutation(() => financeService.voidInvoice(invoice.id, reason));
  const open = invoice.status === 'OPEN' || invoice.status === 'PARTIAL';

  return (
    <>
      <Header title={`${invoice.invoiceNumber} · ${invoice.customer.name}`} status={invoice.status} isOverdue={invoice.isOverdue} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <SummaryStat label="Total"><Money cents={invoice.totalCents} /></SummaryStat>
              <SummaryStat label="Received"><Money cents={invoice.paidCents} /></SummaryStat>
              <SummaryStat label="Balance" tone={invoice.isOverdue ? 'critical' : undefined}><Money cents={invoice.balanceCents} /></SummaryStat>
              <div><dt className="text-xs text-ink-muted">Due</dt><dd className="mt-0.5 text-sm"><DueText {...invoice} /></dd></div>
            </dl>
            <p className="mt-3 text-sm text-ink-muted">{invoice.description} · issued {formatDay(invoice.issueDate)} · {humanize(invoice.customerDetail.paymentTerms)}{invoice.customerDetail.contactName ? ` · attn. ${invoice.customerDetail.contactName}` : ''}</p>
          </Card>
          <Card title="Line items" flush>
            <DataTable caption="Invoice lines" rows={invoice.lines} rowKey={(l) => l.id} columns={[
              { key: 'd', header: 'Description', cell: (l) => <div><p>{l.description}</p><p className="text-xs text-ink-muted">{l.accountCode} {l.accountName}{l.taxable ? '' : ' · tax exempt'}</p></div> },
              { key: 'q', header: 'Qty', numeric: true, cell: (l) => formatQuantity(l.quantityMilli) },
              { key: 'u', header: 'Unit price', numeric: true, cell: (l) => <Money cents={l.unitPriceCents} /> },
              { key: 'a', header: 'Amount', numeric: true, cell: (l) => <Money cents={l.amountCents} /> },
            ]} />
            <dl className="ml-auto w-64 space-y-1 px-4 py-3 text-sm">
              <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd><Money cents={invoice.subtotalCents} /></dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Sales tax</dt><dd><Money cents={invoice.taxCents} /></dd></div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd><Money cents={invoice.totalCents} /></dd></div>
            </dl>
          </Card>
          <Card title="Payments received" flush>
            <DataTable caption="Payments" rows={invoice.payments} rowKey={(p) => p.id} empty={<p className="px-4 py-3 text-sm text-ink-muted">No payments received.</p>} columns={[
              { key: 'd', header: 'Date', cell: (p) => formatDay(p.date) },
              { key: 'm', header: 'Method', cell: (p) => `${p.method}${p.reference ? ` · ${p.reference}` : ''}` },
              { key: 'a', header: 'Amount', numeric: true, cell: (p) => <Money cents={p.amountCents} /> },
            ]} />
          </Card>
        </div>
        <div className="space-y-5">
          <Card title="Actions">
            <div className="flex flex-wrap gap-2">
              {invoice.status === 'DRAFT' && <Button variant="primary" icon={<Send className="size-4" />} loading={issue.isPending} onClick={() => issue.mutate(undefined)}>Issue invoice</Button>}
              {open && <Button variant="primary" icon={<HandCoins className="size-4" />} onClick={() => setPaying(true)}>Record payment</Button>}
              {(invoice.status === 'DRAFT' || (open && invoice.paidCents === 0)) && <Button variant="danger" icon={<Ban className="size-4" />} onClick={() => setVoiding(true)}>Void</Button>}
              {invoice.status === 'PAID' && <p className="text-sm text-ink-muted">Paid in full on {formatDay(invoice.paidOn!)}.</p>}
            </div>
            {invoice.status === 'DRAFT' && <p className="mt-2 text-xs text-ink-muted">Issuing records the revenue and sales tax and adds the total to receivables.</p>}
            <div className="mt-2"><MutationError error={issue.error} /></div>
          </Card>
          <Card title="Ledger entries">
            {invoice.entries.length === 0 ? <p className="text-sm text-ink-muted">Nothing posted yet.</p> : (
              <ul className="space-y-1.5 text-sm">{invoice.entries.map((e) => <li key={e.id} className="flex justify-between"><EntryLink id={e.id} number={e.number} /><span className="text-xs text-ink-muted">{formatDay(e.date)}</span></li>)}</ul>
            )}
          </Card>
        </div>
      </div>
      {paying && <PaymentDialog open onClose={() => setPaying(false)} title={`Payment from ${invoice.customer.name}`} balanceCents={invoice.balanceCents} direction="in" submit={(input) => financeService.receivePayment(invoice.id, input)} />}
      <Dialog open={voiding} onClose={() => setVoiding(false)} title={`Void ${invoice.invoiceNumber}`} footer={<><Button onClick={() => setVoiding(false)}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 3} loading={voidInv.isPending} onClick={async () => { await voidInv.mutateAsync(undefined); setVoiding(false); }}>Void invoice</Button></>}>
        <Field label="Reason" htmlFor="inv-void"><TextInput id="inv-void" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <div className="mt-2"><MutationError error={voidInv.error} /></div>
      </Dialog>
    </>
  );
}
