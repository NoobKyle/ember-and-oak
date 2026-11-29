import { zodResolver } from '@hookform/resolvers/zod';
import { customerSchema } from '@ember/shared';
import { FileText, Plus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { DataTable } from '@/components/data/DataTable';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useCustomers, useFinanceMutation, useInvoices, useReceivablesAging } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { formatDay, humanize } from '@/utils/format';
import { AgingTable } from '../components/AgingTable';
import { DueText, MutationError } from '../components/common';

type Tab = 'invoices' | 'customers' | 'aging';
type Filter = 'UNPAID' | 'overdue' | 'DRAFT' | 'PAID' | 'all';

export function ReceivablesPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'invoices';
  const [filter, setFilter] = useState<Filter>('UNPAID');
  const invoices = useInvoices({ status: filter === 'overdue' || filter === 'all' ? undefined : filter, overdue: filter === 'overdue' ? 'true' : undefined });
  const customers = useCustomers();
  const aging = useReceivablesAging();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <PageHeader
        title="Accounts receivable"
        subtitle="Catering customers, invoices and collections"
        actions={
          <>
            <Segmented label="View" value={tab} onChange={(v) => setParams(v === 'invoices' ? {} : { tab: v }, { replace: true })}
              options={[{ value: 'invoices', label: 'Invoices' }, { value: 'customers', label: 'Customers' }, { value: 'aging', label: 'Aging' }]} />
            {tab === 'customers'
              ? <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>Add customer</Button>
              : <ButtonLink to="/finance/receivables/new" variant="primary" icon={<Plus className="size-4" />}>New invoice</ButtonLink>}
          </>
        }
      />
      <div className="mb-4"><LearnPanel topic="accountsReceivable" /></div>

      {tab === 'aging' && <AgingTable query={aging} kind="ar" />}

      {tab === 'customers' && (
        <Card flush>
          <QueryState query={customers} loading={<Spinner className="p-4" />}>
            {(rows) => (
              <DataTable caption="Customers" rows={rows} rowKey={(r) => r.id} columns={[
                { key: 'n', header: 'Customer', cell: (r) => <div><p className="font-medium text-ink">{r.name}</p><p className="text-xs text-ink-muted">{r.contactName}{r.email ? ` · ${r.email}` : ''}</p></div> },
                { key: 't', header: 'Terms', cell: (r) => humanize(r.paymentTerms) },
                { key: 'i', header: 'Invoices', numeric: true, cell: (r) => r.invoiceCount },
                { key: 'l', header: 'Lifetime sales', numeric: true, cell: (r) => <Money cents={r.lifetimeSalesCents} /> },
                { key: 'o', header: 'Open balance', numeric: true, cell: (r) => <Money cents={r.openBalanceCents} strong={r.openBalanceCents > 0} /> },
                { key: 'v', header: 'Overdue', numeric: true, cell: (r) => <Money cents={r.overdueCents} className={r.overdueCents > 0 ? 'text-critical' : undefined} /> },
              ]} />
            )}
          </QueryState>
        </Card>
      )}

      {tab === 'invoices' && (
        <Card flush>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <Segmented label="Filter invoices" value={filter} onChange={setFilter} options={[
              { value: 'UNPAID', label: 'Unpaid' }, { value: 'overdue', label: 'Overdue' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'PAID', label: 'Paid' }, { value: 'all', label: 'All' },
            ]} />
          </div>
          <QueryState query={invoices} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="No invoices here" />}>
            {(rows) => (
              <DataTable caption="Customer invoices" rows={rows} rowKey={(r) => r.id} columns={[
                { key: 'n', header: 'Invoice', cell: (r) => <Link to={`/finance/receivables/${r.id}`} className="tabular font-medium text-accent-strong hover:underline">{r.invoiceNumber}</Link> },
                { key: 'c', header: 'Customer', cell: (r) => <div><p className="text-ink">{r.customer.name}</p><p className="text-xs text-ink-muted">{r.description}</p></div> },
                { key: 'i', header: 'Issued', cell: (r) => <span className="whitespace-nowrap">{formatDay(r.issueDate)}</span> },
                { key: 'd', header: 'Due', cell: (r) => <DueText {...r} /> },
                { key: 't', header: 'Total', numeric: true, cell: (r) => <Money cents={r.totalCents} /> },
                { key: 'b', header: 'Balance', numeric: true, cell: (r) => <Money cents={r.balanceCents} strong={r.balanceCents > 0} /> },
                { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.isOverdue ? 'OVERDUE' : r.status} /> },
              ]} />
            )}
          </QueryState>
        </Card>
      )}

      {adding && <CustomerDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function CustomerDialog({ onClose }: { onClose: () => void }) {
  type Input = z.input<typeof customerSchema>;
  const form = useForm<Input, unknown, z.output<typeof customerSchema>>({ resolver: zodResolver(customerSchema), defaultValues: { name: '', paymentTerms: 'NET_30' } });
  const create = useFinanceMutation((input: z.output<typeof customerSchema>) => financeService.createCustomer(input));
  const e = form.formState.errors;
  return (
    <Dialog open onClose={onClose} title="Add customer" footer={
      <><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={form.handleSubmit(async (v) => { await create.mutateAsync(v); onClose(); })}>Add customer</Button></>
    }>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Business name" error={e.name?.message} className="sm:col-span-2" htmlFor="c-name"><TextInput id="c-name" {...form.register('name')} /></Field>
        <Field label="Contact" htmlFor="c-contact"><TextInput id="c-contact" {...form.register('contactName')} /></Field>
        <Field label="Email" error={e.email?.message} htmlFor="c-email"><TextInput id="c-email" type="email" {...form.register('email')} /></Field>
        <Field label="Phone" htmlFor="c-phone"><TextInput id="c-phone" {...form.register('phone')} /></Field>
        <Field label="Payment terms" htmlFor="c-terms">
          <SelectInput id="c-terms" {...form.register('paymentTerms')}>
            {['DUE_ON_RECEIPT', 'NET_15', 'NET_30', 'NET_45'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
          </SelectInput>
        </Field>
      </div>
      <div className="mt-2"><MutationError error={create.error} /></div>
    </Dialog>
  );
}
