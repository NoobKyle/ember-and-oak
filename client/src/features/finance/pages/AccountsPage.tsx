import { zodResolver } from '@hookform/resolvers/zod';
import { accountSchema, LEDGER_ACCOUNT_TYPES, type AccountFormInput } from '@ember/shared';
import { Lock, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import type { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { QueryState, Spinner } from '@/components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '@/components/ui/Fields';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAccounts, useFinanceMutation } from '@/hooks/useFinance';
import { financeService } from '@/services/financeService';
import { humanize } from '@/utils/format';
import { MutationError } from '../components/common';
import type { LedgerAccount } from '../types';

const SECTIONS: Array<{ type: LedgerAccount['type']; label: string; topic: 'assetsLiabilities' | 'ownerEquity' | 'revenueExpenses' }> = [
  { type: 'ASSET', label: 'Assets', topic: 'assetsLiabilities' },
  { type: 'LIABILITY', label: 'Liabilities', topic: 'assetsLiabilities' },
  { type: 'EQUITY', label: 'Equity', topic: 'ownerEquity' },
  { type: 'REVENUE', label: 'Revenue', topic: 'revenueExpenses' },
  { type: 'EXPENSE', label: 'Expenses', topic: 'revenueExpenses' },
];

const SUBTYPES: Record<LedgerAccount['type'], string[]> = {
  ASSET: ['CASH', 'RECEIVABLE', 'INVENTORY', 'PREPAID', 'OTHER_ASSET', 'FIXED_ASSET', 'CONTRA_ASSET'],
  LIABILITY: ['CURRENT_LIABILITY', 'LONG_TERM_LIABILITY'],
  EQUITY: ['CONTRIBUTED_CAPITAL', 'DISTRIBUTIONS', 'RETAINED_EARNINGS'],
  REVENUE: ['OPERATING_REVENUE', 'OTHER_INCOME'],
  EXPENSE: ['COGS', 'PAYROLL', 'OCCUPANCY', 'OPERATING', 'NON_CASH', 'OTHER_EXPENSE'],
};

export function AccountsPage() {
  const [showInactive, setShowInactive] = useState(false);
  const accounts = useAccounts({ includeInactive: showInactive ? 'true' : undefined });
  const [editing, setEditing] = useState<LedgerAccount | 'new' | null>(null);
  const toggle = useFinanceMutation((a: LedgerAccount) => financeService.setAccountActive(a.id, !a.isActive));

  return (
    <>
      <PageHeader
        title="Chart of accounts"
        subtitle="The categories every transaction is recorded in. Balances are as of the books-through date."
        actions={
          <>
            <label className="inline-flex items-center gap-2 text-sm text-ink-muted">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="accent-accent" /> Show inactive
            </label>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>New account</Button>
          </>
        }
      />
      <MutationError error={toggle.error} />
      <QueryState query={accounts} loading={<Spinner />}>
        {(rows) => (
          <div className="space-y-4">
            {SECTIONS.map((section) => {
              const items = rows.filter((a) => a.type === section.type);
              const total = items.reduce((s, a) => s + a.balanceCents, 0);
              return (
                <Card key={section.type} flush
                  title={<span className="inline-flex items-center gap-1">{section.label} <LearnTip topic={section.topic} /></span>}
                  action={<span className="text-sm text-ink-muted">Total <Money cents={total} strong className="ml-1 text-ink" /></span>}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-line bg-surface-muted text-left text-xs text-ink-muted">
                          <th className="w-20 px-4 py-2 font-medium">Code</th>
                          <th className="px-4 py-2 font-medium">Account</th>
                          <th className="px-4 py-2 font-medium">Category</th>
                          <th className="px-4 py-2 text-right font-medium">Balance</th>
                          <th className="w-40 px-4 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((a) => (
                          <tr key={a.id} className={`border-b border-line last:border-0 ${a.isActive ? '' : 'text-ink-subtle'}`}>
                            <td className="tabular px-4 py-2">{a.code}</td>
                            <td className="px-4 py-2">
                              <Link to={`/finance/reports/general-ledger?accountId=${a.id}`} className={`hover:underline ${a.parentCode ? 'pl-4' : ''} ${a.isActive ? 'text-ink' : ''}`}>{a.name}</Link>
                              <span className="ml-2 inline-flex gap-1 align-middle">
                                {a.isSystem && <Badge tone="neutral"><Lock className="size-3" aria-hidden />Control</Badge>}
                                {!a.isActive && <Badge tone="neutral">Inactive</Badge>}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-ink-muted">{a.reportingCategory ?? humanize(a.subtype ?? '')}</td>
                            <td className="px-4 py-2 text-right"><Money cents={a.balanceCents} /></td>
                            <td className="px-4 py-2 text-right">
                              <span className="inline-flex gap-1">
                                <Button variant="ghost" className="h-7 px-2" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}><Pencil className="size-3.5" /></Button>
                                {!a.isSystem && (
                                  <Button variant="ghost" className="h-7 px-2 text-xs" loading={toggle.isPending && toggle.variables?.id === a.id} onClick={() => toggle.mutate(a)}>
                                    {a.isActive ? 'Deactivate' : 'Activate'}
                                  </Button>
                                )}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </QueryState>
      {editing && <AccountDialog account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AccountDialog({ account, onClose }: { account: LedgerAccount | null; onClose: () => void }) {
  const form = useForm<z.input<typeof accountSchema>, unknown, AccountFormInput>({
    resolver: zodResolver(accountSchema),
    defaultValues: account
      ? { code: account.code, name: account.name, type: account.type, subtype: account.subtype ?? '', reportingCategory: account.reportingCategory ?? '', parentCode: account.parentCode ?? null, description: account.description ?? '' }
      : { code: '', name: '', type: 'EXPENSE', subtype: 'OPERATING', reportingCategory: '', parentCode: null, description: '' },
  });
  const type = form.watch('type');
  const save = useFinanceMutation((input: AccountFormInput) => (account ? financeService.updateAccount(account.id, input) : financeService.createAccount(input)));
  const used = (account?.postedLines ?? 0) > 0;
  const e = form.formState.errors;

  return (
    <Dialog
      open
      onClose={onClose}
      title={account ? `Edit ${account.code} ${account.name}` : 'New account'}
      description={used ? 'Code and type are locked because this account has posted transactions.' : 'Codes follow the chart: 1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue, 5xxx–7xxx expenses.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={form.handleSubmit(async (input) => { await save.mutateAsync({ ...input, parentCode: input.parentCode || null }); onClose(); })}>
            {account ? 'Save changes' : 'Create account'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" error={e.code?.message} htmlFor="acct-code"><TextInput id="acct-code" disabled={used} {...form.register('code')} /></Field>
        <Field label="Type" htmlFor="acct-type">
          <SelectInput id="acct-type" disabled={used} {...form.register('type')}>
            {LEDGER_ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
          </SelectInput>
        </Field>
        <Field label="Name" error={e.name?.message} className="sm:col-span-2" htmlFor="acct-name"><TextInput id="acct-name" {...form.register('name')} /></Field>
        <Field label="Subtype" htmlFor="acct-sub">
          <SelectInput id="acct-sub" {...form.register('subtype')}>
            {SUBTYPES[type as LedgerAccount['type']]?.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </SelectInput>
        </Field>
        <Field label="Reporting category" hint="Groups the account on statements" htmlFor="acct-cat"><TextInput id="acct-cat" {...form.register('reportingCategory')} /></Field>
        <Field label="Description" className="sm:col-span-2" htmlFor="acct-desc"><TextArea id="acct-desc" rows={2} {...form.register('description')} /></Field>
      </div>
      <div className="mt-3"><MutationError error={save.error} /></div>
    </Dialog>
  );
}
