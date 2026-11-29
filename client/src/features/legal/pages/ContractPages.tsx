import { ArrowLeft, FileSignature, FileText, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useContract, useContracts, usePolicies, usePolicy } from '@/hooks/useLegal';
import { formatDay, formatMoney, humanize } from '@/utils/format';
import { DefRow, History } from '@/features/operations/components/common';
import { RecordStatusBadge, relDays } from '../components/common';
import { NewContractDialog, RenewContractDialog, RenewPolicyDialog } from '../components/LegalDialogs';

const TYPES = ['LEASE', 'SUPPLY', 'SERVICE', 'UTILITY', 'INSURANCE', 'SOFTWARE', 'FINANCING', 'CORPORATE'];

export function ContractsPage() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = useContracts({ type: type || undefined, q: q || undefined });
  return (
    <>
      <PageHeader title="Contracts" subtitle="Lease, insurance, supply, service and financing agreements: parties, dates, value, payment terms and the signed copy"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add contract</Button>} />
      <div className="mb-4"><LearnPanel topic="contracts" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <SelectInput aria-label="Type" className="w-auto" value={type} onChange={(e) => setParams(e.target.value ? { type: e.target.value } : {}, { replace: true })}>
            <option value="">All types</option>{TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
          </SelectInput>
          <TextInput aria-label="Search contracts" className="h-8 w-56" placeholder="Search name, party or ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileSignature} compact title="No contracts" />}>
          {(rows) => (
            <DataTable caption="Contracts" rows={rows} rowKey={(c) => c.id} columns={[
              { key: 'n', header: 'Contract', cell: (c) => <span><Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/legal/contracts/${c.id}`}><span className="tabular mr-1.5 text-accent-strong">{c.contractNumber}</span>{c.title}</Link><span className="block text-xs text-ink-muted">{humanize(c.type)}</span></span> },
              { key: 'p', header: 'Party', cell: (c) => (c.vendor ? <Link className="text-ink-muted hover:underline" to={`/vendors/${c.vendor.id}`}>{c.vendor.name}</Link> : <span className="text-ink-muted">{c.counterparty}</span>) },
              { key: 'e', header: 'Effective', cell: (c) => formatDay(c.effectiveOn, 'short') },
              { key: 'x', header: 'Expires', cell: (c) => (c.endDate ? formatDay(c.endDate, 'short') : <span className="text-ink-subtle">Month to month</span>) },
              { key: 'r', header: 'Notice by', cell: (c) => (c.noticeBy && !c.noticePassed ? <span className={c.status === 'EXPIRING' ? 'font-medium text-warning' : ''}>{formatDay(c.noticeBy, 'short')}</span> : '—') },
              { key: 'v', header: 'Value / yr', numeric: true, cell: (c) => (c.annualValueCents ? <Money cents={c.annualValueCents} /> : c.totalValueCents ? <span className="text-xs text-ink-muted">{formatMoney(c.totalValueCents)} total</span> : '—') },
              { key: 't', header: 'Payment terms', cell: (c) => <span className="text-xs text-ink-muted">{c.paymentTerms ?? '—'}</span> },
              { key: 'd', header: 'Document', cell: (c) => (c.document ? <Link className="inline-flex items-center gap-1 text-xs text-accent-strong hover:underline" to={`/documents/${c.document.id}`}><FileText className="size-3.5" />View</Link> : '—') },
              { key: 's', header: 'Status', cell: (c) => <span className="inline-flex flex-wrap gap-1"><RecordStatusBadge status={c.status} />{c.autoRenew && <Badge>Auto-renews</Badge>}</span> },
            ]} />
          )}
        </QueryState>
      </Card>
      {adding && <NewContractDialog onClose={() => setAdding(false)} />}
    </>
  );
}

export function ContractPage() {
  const { id = '' } = useParams();
  const q = useContract(id);
  const [renewing, setRenewing] = useState(false);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const c = q.data;
  return (
    <>
      <Link to="/legal/contracts" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Contracts</Link>
      <PageHeader title={c.title} eyebrow={`${c.contractNumber ?? ''} · ${humanize(c.type)}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><RecordStatusBadge status={c.status} />{c.autoRenew && <Badge>Auto-renews</Badge>}{c.noticeBy && !c.noticePassed && <span className="text-ink-muted">Give notice by {formatDay(c.noticeBy)}</span>}</span>}
        actions={c.endDate && c.status !== 'EXPIRED' && c.type !== 'INSURANCE' && <Button icon={<RefreshCw className="size-4" />} onClick={() => setRenewing(true)}>Renew</Button>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Terms">
            <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <DefRow label="Parties">{c.parties}</DefRow>
              <DefRow label="Counterparty">{c.vendor ? <Link className="text-accent-strong hover:underline" to={`/vendors/${c.vendor.id}`}>{c.vendor.name}</Link> : c.counterparty}</DefRow>
              <DefRow label="Effective">{formatDay(c.effectiveOn)}</DefRow>
              <DefRow label="Expires">{c.endDate ? `${formatDay(c.endDate)}${c.daysToEnd !== null ? ` (${relDays(c.daysToEnd)})` : ''}` : 'Month to month'}</DefRow>
              <DefRow label="Renewal date">{c.renewsOn ? formatDay(c.renewsOn) : '—'}</DefRow>
              <DefRow label="Notice period">{c.noticeDays ? `${c.noticeDays} days` : '—'}</DefRow>
              <DefRow label="Annual value">{c.annualValueCents ? <Money cents={c.annualValueCents} /> : '—'}</DefRow>
              <DefRow label="Total value">{c.totalValueCents ? <Money cents={c.totalValueCents} /> : '—'}</DefRow>
              <DefRow label="Payment terms">{c.paymentTerms ?? '—'}</DefRow>
            </dl>
            {c.terms && <p className="mt-3 text-sm text-ink">{c.terms}</p>}
            {c.notes && <p className="mt-3 whitespace-pre-line rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">{c.notes}</p>}
          </Card>
          {c.vendor && (
            <Card title={`Billed by ${c.vendor.name} this year`} flush>
              <p className="px-4 pt-3 text-sm text-ink-muted"><Money cents={c.spend.yearToDateCents} /> across {c.spend.bills} bills · <Money cents={c.spend.paidCents} /> paid</p>
              <DataTable dense caption="Recent bills" rows={c.spend.recent} rowKey={(b) => b.id} columns={[
                { key: 'n', header: 'Bill', cell: (b) => <Link className="tabular text-accent-strong hover:underline" to={`/finance/payables/${b.id}`}>{b.billNumber}</Link> },
                { key: 'd', header: 'Date', cell: (b) => formatDay(b.issueDate, 'short') },
                { key: 'a', header: 'Amount', numeric: true, cell: (b) => <Money cents={b.amountCents} /> },
                { key: 's', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
              ]} />
            </Card>
          )}
          <Card title="History"><History rows={c.history} /></Card>
        </div>
        <div className="space-y-5">
          <Card title="Signed copy">{c.document ? <Link className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-strong hover:underline" to={`/documents/${c.document.id}`}><FileText className="size-4" />{c.document.title}</Link> : <p className="text-sm text-ink-muted">No document linked.</p>}</Card>
          {c.policies.length > 0 && <Card title="Policies under this contract"><ul className="space-y-1 text-sm">{c.policies.map((p) => <li key={p.id}><Link className="text-accent-strong hover:underline" to={`/legal/insurance/${p.id}`}>{p.title}</Link> <span className="text-xs text-ink-muted">{p.policyNumber}</span></li>)}</ul></Card>}
        </div>
      </div>
      {renewing && <RenewContractDialog contract={c} onClose={() => setRenewing(false)} />}
    </>
  );
}

export function InsurancePage() {
  const q = usePolicies(true);
  return (
    <>
      <PageHeader title="Insurance" subtitle="Policies, coverage limits, deductibles, premiums and renewal dates" />
      <div className="mb-4"><LearnPanel topic="insuranceCoverage" /></div>
      <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ShieldCheck} compact title="No policies" />}>
        {(rows) => (
          <>
            <div className="grid gap-5 md:grid-cols-2">
              {rows.filter((p) => p.status !== 'RENEWED').map((p) => (
                <Card key={p.id} title={<Link className="hover:text-accent-strong hover:underline" to={`/legal/insurance/${p.id}`}>{p.title}</Link>} action={<RecordStatusBadge status={p.status} />}>
                  <p className="text-xs text-ink-muted">{p.carrier?.name} · {p.policyNumber} · {formatDay(p.effectiveOn, 'short')} – {formatDay(p.expiresOn, 'short')} ({relDays(p.daysToExpiry)})</p>
                  <ul className="mt-3 space-y-1 text-sm">
                    {p.coverages.slice(0, 5).map((c) => <li key={c.label} className="flex justify-between gap-3"><span className="text-ink-muted">{c.label}</span><span className="tabular text-ink">{c.limitCents ? formatMoney(c.limitCents) : 'Statutory'}</span></li>)}
                  </ul>
                  <p className="mt-3 border-t border-line pt-2 text-sm">Premium <span className="font-medium"><Money cents={p.premiumCents} /></span> · deductible <Money cents={p.deductibleCents} /></p>
                </Card>
              ))}
            </div>
            <Card className="mt-5" title="Past terms" flush>
              <DataTable dense caption="Past policy terms" rows={rows.filter((p) => p.status === 'RENEWED')} rowKey={(p) => p.id} columns={[
                { key: 't', header: 'Policy', cell: (p) => <Link className="text-accent-strong hover:underline" to={`/legal/insurance/${p.id}`}>{p.title}</Link> },
                { key: 'n', header: 'Number', cell: (p) => <span className="tabular text-xs">{p.policyNumber}</span> },
                { key: 'd', header: 'Term', cell: (p) => `${formatDay(p.effectiveOn, 'short')} – ${formatDay(p.expiresOn, 'short')}` },
                { key: 'p', header: 'Premium', numeric: true, cell: (p) => <Money cents={p.premiumCents} /> },
              ]} />
            </Card>
          </>
        )}
      </QueryState>
    </>
  );
}

export function PolicyPage() {
  const { id = '' } = useParams();
  const q = usePolicy(id);
  const [renewing, setRenewing] = useState(false);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const p = q.data;
  return (
    <>
      <Link to="/legal/insurance" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Insurance</Link>
      <PageHeader title={p.title} eyebrow={`${p.carrier?.name ?? ''} · ${p.policyNumber}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><RecordStatusBadge status={p.status} /><span className="text-ink-muted">{formatDay(p.effectiveOn)} – {formatDay(p.expiresOn)} · {relDays(p.daysToExpiry)}</span></span>}
        actions={p.status !== 'RENEWED' && p.status !== 'EXPIRED' && <Button variant={p.status === 'PENDING_RENEWAL' ? 'primary' : 'secondary'} icon={<RefreshCw className="size-4" />} onClick={() => setRenewing(true)}>Bind renewal</Button>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Coverage" flush>
          <DataTable caption="Coverage limits" rows={p.coverages} rowKey={(c) => c.label} columns={[
            { key: 'l', header: 'Coverage', cell: (c) => <span>{c.label}{c.note && <span className="block text-xs text-ink-muted">{c.note}</span>}</span> },
            { key: 'v', header: 'Limit', numeric: true, cell: (c) => (c.limitCents ? <Money cents={c.limitCents} /> : 'Statutory') },
          ]} />
          {p.notes && <p className="border-t border-line px-4 py-2 text-xs text-ink-muted">{p.notes}</p>}
        </Card>
        <div className="space-y-5">
          <Card title="Cost">
            <dl className="space-y-1.5">
              <DefRow label="Annual premium"><Money cents={p.premiumCents} /></DefRow>
              <DefRow label="Deductible"><Money cents={p.deductibleCents} /></DefRow>
              <DefRow label="Billed this term"><Money cents={p.premiums.billedThisTermCents} /></DefRow>
              <DefRow label="Paid this term"><Money cents={p.premiums.paidThisTermCents} /></DefRow>
            </dl>
            <p className="mt-2 text-xs text-ink-muted">Premium bills from the carrier post to 6300 Insurance. When several policies are billed together, the bills cover the package.</p>
          </Card>
          <Card title="Documents & contract">
            <ul className="space-y-1.5 text-sm">
              {p.document && <li><Link className="inline-flex items-center gap-1.5 text-accent-strong hover:underline" to={`/documents/${p.document.id}`}><FileText className="size-4" />{p.document.title}</Link></li>}
              {p.contract && <li><Link className="text-accent-strong hover:underline" to={`/legal/contracts/${p.contract.id}`}>{p.contract.contractNumber} {p.contract.title}</Link></li>}
              {p.carrier && <li><Link className="text-accent-strong hover:underline" to={`/vendors/${p.carrier.id}`}>{p.carrier.name}</Link></li>}
            </ul>
          </Card>
        </div>
      </div>
      <Card className="mt-5" title="Premium bills" flush>
        <DataTable dense caption="Premium bills" rows={p.premiums.bills} rowKey={(b) => b.id} columns={[
          { key: 'n', header: 'Bill', cell: (b) => <Link className="tabular text-accent-strong hover:underline" to={`/finance/payables/${b.id}`}>{b.billNumber}</Link> },
          { key: 'd', header: 'Date', cell: (b) => formatDay(b.issueDate, 'short') },
          { key: 'x', header: 'Description', cell: (b) => <span className="text-ink-muted">{b.description}</span> },
          { key: 'a', header: 'Amount', numeric: true, cell: (b) => <Money cents={b.amountCents} /> },
          { key: 's', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
        ]} />
      </Card>
      {renewing && <RenewPolicyDialog policy={p} onClose={() => setRenewing(false)} />}
    </>
  );
}
