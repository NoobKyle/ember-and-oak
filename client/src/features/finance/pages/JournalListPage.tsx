import { BookOpen, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryState, Spinner } from '@/components/ui/Feedback';
import { TextInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { Pagination, Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useJournal } from '@/hooks/useFinance';
import { useDebouncedValue } from '@/hooks/useNavigationData';
import { formatDay, humanize } from '@/utils/format';

const SOURCES = ['MANUAL', 'REVERSAL', 'SALES', 'BILL', 'BILL_PAYMENT', 'PAYROLL', 'PAYROLL_TAX', 'LOAN', 'DEPRECIATION', 'INVENTORY', 'SALES_TAX', 'MERCHANT_FEES', 'EQUITY', 'ADJUSTMENT'];

export function JournalListPage() {
  const [status, setStatus] = useState<'all' | 'DRAFT' | 'POSTED'>('all');
  const [source, setSource] = useState('');
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(text.trim(), 250);
  const query = useJournal({ page, pageSize: 25, status: status === 'all' ? undefined : status, source: source || undefined, q: q || undefined });

  const reset = () => setPage(1);

  return (
    <>
      <PageHeader
        title="Journal"
        subtitle="Every financial event as a balanced double-entry record"
        actions={<ButtonLink to="/finance/journal/new" variant="primary" icon={<Plus className="size-4" />}>New entry</ButtonLink>}
      />
      <div className="mb-4">
        <LearnPanel topic="debitsCredits" />
      </div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="Status" value={status} onChange={(v) => { setStatus(v); reset(); }} options={[{ value: 'all', label: 'All' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'POSTED', label: 'Posted' }]} />
          <select aria-label="Source" value={source} onChange={(e) => { setSource(e.target.value); reset(); }} className="h-8 rounded-md border border-line-strong bg-surface px-2 text-sm">
            <option value="">All sources</option>
            {SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-subtle" aria-hidden />
            <TextInput aria-label="Search entries" placeholder="Memo, reference or JE number" value={text} onChange={(e) => { setText(e.target.value); reset(); }} className="pl-8" />
          </div>
          {query.isFetching && !query.isPending && <Spinner label="" className="w-4" />}
        </div>
        <QueryState query={query} loading={<Spinner className="p-4" />} isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={BookOpen} title="No entries match" message="Try another filter or search." compact />}
        >
          {(data) => (
            <>
              <DataTable
                caption="Journal entries"
                rows={data.items}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'n', header: 'Entry', cell: (r) => <Link to={`/finance/journal/${r.id}`} className="tabular font-medium text-accent-strong hover:underline">{r.number}</Link> },
                  { key: 'd', header: 'Date', cell: (r) => <span className="whitespace-nowrap">{formatDay(r.date)}</span> },
                  {
                    key: 'm', header: 'Description', cell: (r) => (
                      <div className="min-w-56">
                        <p className="text-ink">{r.memo}</p>
                        <p className="text-xs text-ink-muted">
                          {humanize(r.source)}{r.reference ? ` · ${r.reference}` : ''}
                          {r.sourceDocument && <> · <Link to={r.sourceDocument.href} className="text-accent-strong hover:underline">{r.sourceDocument.label}</Link></>}
                        </p>
                      </div>
                    ),
                  },
                  { key: 'a', header: 'Accounts', cell: (r) => <span className="text-xs text-ink-muted">{r.accounts.join(', ')}{r.lineCount > 3 ? '…' : ''}</span> },
                  { key: 't', header: 'Amount', numeric: true, cell: (r) => <Money cents={r.totalCents} /> },
                  {
                    key: 's', header: 'Status', cell: (r) => (
                      <span className="flex flex-wrap gap-1">
                        <StatusBadge status={r.status} />
                        {r.reversed && <Badge tone="neutral">Reversed</Badge>}
                        {r.isReversal && <Badge tone="accent">Reversal</Badge>}
                        {!r.balanced && <Badge tone="warning">Unbalanced</Badge>}
                      </span>
                    ),
                  },
                ]}
              />
              <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
