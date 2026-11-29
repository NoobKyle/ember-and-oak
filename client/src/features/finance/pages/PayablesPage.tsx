import { FileText, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBills, usePayablesAging } from '@/hooks/useFinance';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { formatDay } from '@/utils/format';
import { AgingTable } from '../components/AgingTable';
import { DueText } from '../components/common';

type Filter = 'UNPAID' | 'overdue' | 'DRAFT' | 'PAID' | 'all';

export function PayablesPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'aging' ? 'aging' : 'bills';
  const [filter, setFilter] = useState<Filter>('UNPAID');
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 250);
  const bills = useBills({
    status: filter === 'overdue' || filter === 'all' ? undefined : filter,
    overdue: filter === 'overdue' ? 'true' : undefined,
    q: q || undefined,
  });
  const aging = usePayablesAging();
  const totalOpen = bills.data?.reduce((s, b) => s + (b.status === 'OPEN' || b.status === 'PARTIAL' ? b.balanceCents : 0), 0) ?? 0;

  return (
    <>
      <PageHeader
        title="Accounts payable"
        subtitle="Vendor invoices: enter, approve, pay"
        actions={
          <>
            <Segmented label="View" value={tab} onChange={(v) => setParams(v === 'aging' ? { tab: 'aging' } : {}, { replace: true })} options={[{ value: 'bills', label: 'Bills' }, { value: 'aging', label: 'Aging' }]} />
            <ButtonLink to="/finance/payables/new" variant="primary" icon={<Plus className="size-4" />}>Enter bill</ButtonLink>
          </>
        }
      />
      <div className="mb-4"><LearnPanel topic="accountsPayable" /></div>
      {tab === 'aging' ? (
        <AgingTable query={aging} kind="ap" />
      ) : (
        <Card flush>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <Segmented label="Filter bills" value={filter} onChange={setFilter} options={[
              { value: 'UNPAID', label: 'Unpaid' }, { value: 'overdue', label: 'Overdue' }, { value: 'DRAFT', label: 'Awaiting approval' },
              { value: 'PAID', label: 'Paid' }, { value: 'all', label: 'All' },
            ]} />
            {(filter === 'UNPAID' || filter === 'overdue') && bills.data && <span className="text-sm text-ink-muted">Open balance <Money cents={totalOpen} strong className="text-ink" /></span>}
            <div className="relative ml-auto w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
              <TextInput aria-label="Search bills" placeholder="Vendor, invoice # or description" value={text} onChange={(e) => setText(e.target.value)} className="pl-8" />
            </div>
          </div>
          <QueryState query={bills} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0}
            empty={<EmptyState icon={FileText} compact title="No bills here" message={filter === 'overdue' ? 'Nothing is overdue.' : undefined} />}>
            {(rows) => (
              <DataTable
                caption="Vendor bills"
                rows={rows}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'v', header: 'Vendor', cell: (r) => <Link to={`/finance/payables/${r.id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{r.vendor.name}</Link> },
                  { key: 'n', header: 'Invoice', cell: (r) => <div><p className="tabular">{r.billNumber}</p><p className="max-w-64 truncate text-xs text-ink-muted">{r.description}</p></div> },
                  { key: 'i', header: 'Dated', cell: (r) => <span className="whitespace-nowrap">{formatDay(r.issueDate)}</span> },
                  { key: 'd', header: 'Due', cell: (r) => <DueText {...r} /> },
                  { key: 'a', header: 'Amount', numeric: true, cell: (r) => <Money cents={r.amountCents} /> },
                  { key: 'b', header: 'Balance', numeric: true, cell: (r) => <Money cents={r.balanceCents} strong={r.balanceCents > 0} /> },
                  { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.isOverdue ? 'OVERDUE' : r.status} /> },
                ]}
              />
            )}
          </QueryState>
        </Card>
      )}
    </>
  );
}
