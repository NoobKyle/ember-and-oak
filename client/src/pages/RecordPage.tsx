import { ArrowLeft, ChevronRight, FileSearch, Info } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useRecordPreview } from '@/hooks/useNavigationData';
import { ApiRequestError } from '@/services/apiClient';
import { sectionByKey } from '@/layouts/sections';
import type { RecordField, RecordType } from '@/types';
import { formatDay, formatMoney } from '@/utils/format';

interface RecordPageProps {
  type: RecordType;
  sectionKey: string;
  /** Breadcrumb label for the record collection, e.g. "Payables". */
  collection: string;
}

function renderValue(field: RecordField) {
  if (field.value === null || field.value === '') return <span className="text-ink-subtle">—</span>;
  const text =
    field.kind === 'money' ? formatMoney(Number(field.value))
    : field.kind === 'date' ? formatDay(String(field.value))
    : String(field.value);
  return field.href ? <Link to={field.href} className="text-accent-strong hover:underline">{text}</Link> : text;
}

/** Read-only record view used until each module ships its full detail pages. */
export function RecordPage({ type, sectionKey, collection }: RecordPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const section = sectionByKey(sectionKey);
  const record = useRecordPreview(type, id);
  const notFound = record.error instanceof ApiRequestError && record.error.status === 404;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-xs text-ink-muted">
        <Link to={section.path} className="hover:text-ink">{section.label}</Link>
        <ChevronRight className="size-3" aria-hidden />
        <span>{collection}</span>
        {record.data && (
          <>
            <ChevronRight className="size-3" aria-hidden />
            <span className="truncate text-ink">{record.data.title}</span>
          </>
        )}
      </nav>

      {record.isPending ? (
        <Card><Skeleton className="h-6 w-64" /><Skeleton className="mt-4 h-32 w-full" /></Card>
      ) : notFound ? (
        <Card>
          <EmptyState icon={FileSearch} title="Record not found" message="It may have been removed, or the link is out of date."
            action={<Link to={section.path} className="text-sm font-medium text-accent-strong hover:underline">Back to {section.label}</Link>} />
        </Card>
      ) : record.isError || !record.data ? (
        <ErrorMessage error={record.error} onRetry={() => record.refetch()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div className="min-w-0">
                <h1 className="text-lg font-semibold tracking-tight text-ink">{record.data.title}</h1>
                <p className="mt-0.5 text-sm text-ink-muted">{record.data.subtitle}</p>
              </div>
              {record.data.status && <StatusBadge status={record.data.status} />}
            </div>
            <dl className="grid gap-x-6 gap-y-3 pt-3 sm:grid-cols-2">
              {record.data.fields.map((f) => (
                <div key={f.label} className={f.label === 'Notes' || f.label === 'Description' ? 'sm:col-span-2' : undefined}>
                  <dt className="text-xs font-medium text-ink-muted">{f.label}</dt>
                  <dd className={`mt-0.5 text-sm text-ink ${f.kind === 'money' || f.kind === 'number' ? 'tabular' : ''}`}>{renderValue(f)}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <div className="space-y-5">
            {record.data.related.length > 0 && (
              <Card title="Related">
                <ul className="space-y-1.5 text-sm">
                  {record.data.related.map((r) => (
                    <li key={r.href}>
                      <Link to={r.href} className="text-accent-strong hover:underline">{r.label}</Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <div className="flex items-start gap-2 rounded-md border border-line bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <p>Editing and full history for this record arrive with the {section.label} module.</p>
            </div>
            <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden /> Back
            </button>
          </div>
        </div>
      )}
    </>
  );
}
