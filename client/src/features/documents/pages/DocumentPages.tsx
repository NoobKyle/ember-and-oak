import { ArrowLeft, FileText, Link2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput, TextInput } from '@/components/ui/Fields';
import { PageHeader } from '@/components/ui/PageHeader';
import { useDocument, useDocuments } from '@/hooks/useLegal';
import { formatDay, humanize } from '@/utils/format';
import { MarkdownView } from '@/features/hr/components/common';
import { DefRow } from '@/features/operations/components/common';

const CATEGORIES = ['CONTRACT', 'FORMATION', 'PERMIT', 'LICENSE', 'INSURANCE', 'TAX', 'POLICY', 'INVOICE', 'HR', 'OTHER'];
const size = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.round(b / 1000)} KB`);

export function DocumentsPage() {
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [expiring, setExpiring] = useState(false);
  const list = useDocuments({ category: category || undefined, q: q || undefined, expiring: expiring || undefined });
  return (
    <>
      <PageHeader title="Documents" subtitle="Formation papers, contracts, permits, insurance, policies and records, linked to what they support. HR files live under Employees." />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <SelectInput aria-label="Category" className="w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All (excluding HR)</option>{CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
          </SelectInput>
          <TextInput aria-label="Search documents" className="h-8 w-56" placeholder="Search title or file" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" className="accent-accent" checked={expiring} onChange={(e) => setExpiring(e.target.checked)} />Expiring within 90 days</label>
        </div>
        <QueryState query={list} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="No documents" />}>
          {(rows) => (
            <DataTable caption="Document library" rows={rows} rowKey={(d) => d.id} columns={[
              { key: 't', header: 'Document', cell: (d) => <span><Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/documents/${d.id}`}>{d.title}</Link><span className="block text-xs text-ink-subtle">{d.fileName} · {size(d.sizeBytes)}</span></span> },
              { key: 'c', header: 'Category', cell: (d) => <Badge>{humanize(d.category)}</Badge> },
              { key: 'w', header: 'Party', cell: (d) => <span className="text-ink-muted">{d.vendor?.name ?? d.employee?.name ?? '—'}</span> },
              { key: 'i', header: 'Issued', cell: (d) => (d.issuedAt ? formatDay(d.issuedAt, 'short') : '—') },
              { key: 'e', header: 'Expires', cell: (d) => (d.expiresAt ? <span className={d.expired ? 'text-ink-subtle line-through' : ''}>{formatDay(d.expiresAt, 'short')}</span> : '—') },
              { key: 'l', header: 'Linked records', numeric: true, cell: (d) => (d.links ? <span className="inline-flex items-center gap-1"><Link2 className="size-3.5 text-ink-subtle" aria-hidden />{d.links}</span> : '—') },
            ]} />
          )}
        </QueryState>
      </Card>
    </>
  );
}

export function DocumentPage() {
  const { id = '' } = useParams();
  const q = useDocument(id);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const d = q.data;
  return (
    <>
      <Link to="/documents" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Documents</Link>
      <PageHeader title={d.title} eyebrow={humanize(d.category)} subtitle={d.description ?? undefined} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">{d.body ? <MarkdownView text={d.body} /> : <EmptyState icon={FileText} compact title={d.fileName} message="The file is on record; no text version is stored." />}</Card>
        <div className="space-y-5">
          <Card title="File">
            <dl className="space-y-1.5">
              <DefRow label="File">{d.fileName}</DefRow>
              <DefRow label="Size">{size(d.sizeBytes)}</DefRow>
              <DefRow label="Issued">{d.issuedAt ? formatDay(d.issuedAt) : '—'}</DefRow>
              <DefRow label="Expires">{d.expiresAt ? `${formatDay(d.expiresAt)}${d.expired ? ' (expired)' : ''}` : '—'}</DefRow>
            </dl>
          </Card>
          <Card title="Linked records">
            {d.links.length === 0 ? <p className="text-sm text-ink-muted">Not linked to any record.</p> : <ul className="space-y-1.5 text-sm">{d.links.map((l) => <li key={l.href + l.label}><Link className="text-accent-strong hover:underline" to={l.href}>{l.label}</Link></li>)}</ul>}
          </Card>
        </div>
      </div>
    </>
  );
}
