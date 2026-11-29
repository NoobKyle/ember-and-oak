import { ArrowLeft, CheckCircle2, ClipboardCheck, FileText, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { LearnPanel } from '@/components/ui/LearnTip';
import { PageHeader } from '@/components/ui/PageHeader';
import { useInspection, useInspections, useLegalMutation, useLegalRecord, useLegalRecords } from '@/hooks/useLegal';
import { legalService } from '@/services/legalService';
import { formatDay, humanize } from '@/utils/format';
import { MutationError, useBusinessDate } from '@/features/finance/components/common';
import { DefRow } from '@/features/operations/components/common';
import { KIND_LABELS, recordTypeLabel, RecordStatusBadge, relDays } from '../components/common';
import { RecordInspectionDialog, RenewRecordDialog } from '../components/LegalDialogs';
import type { LegalRecord } from '../types';

function RecordTable({ rows }: { rows: LegalRecord[] }) {
  return (
    <DataTable caption="Records" rows={rows} rowKey={(r) => r.id} columns={[
      { key: 't', header: 'Record', cell: (r) => <span><Link className="font-medium text-ink hover:text-accent-strong hover:underline" to={`/legal/records/${r.id}`}>{r.title}</Link><span className="block text-xs text-ink-muted">{recordTypeLabel(r.type)}{r.employee ? ` · ${r.employee.name}` : ''}</span></span> },
      { key: 'i', header: 'Issued by', cell: (r) => <span className="text-ink-muted">{r.issuer}</span> },
      { key: 'n', header: 'Reference', cell: (r) => <span className="tabular text-xs text-ink-muted">{r.referenceNumber ?? '—'}</span> },
      { key: 'd', header: 'Issued', cell: (r) => (r.issuedOn ? formatDay(r.issuedOn, 'short') : '—') },
      { key: 'e', header: 'Expires', cell: (r) => (r.expiresOn ? <span className={r.expiringSoon ? 'font-medium text-warning' : ''}>{formatDay(r.expiresOn, 'short')}{r.daysToExpiry !== null && r.expiringSoon && <span className="block text-xs">{relDays(r.daysToExpiry)}</span>}</span> : <span className="text-ink-subtle">No expiry</span>) },
      { key: 'f', header: 'Document', cell: (r) => (r.document ? <Link className="inline-flex items-center gap-1 text-xs text-accent-strong hover:underline" to={`/documents/${r.document.id}`}><FileText className="size-3.5" />View</Link> : '—') },
      { key: 's', header: 'Status', cell: (r) => <RecordStatusBadge status={r.status} /> },
    ]} />
  );
}

export function CorporateRecordsPage() {
  const q = useLegalRecords({ kind: 'CORPORATE' });
  return (
    <>
      <PageHeader title="Corporate records" subtitle="Formation, the company agreement, ownership, EIN, assumed name and the commercial lease" />
      <Card flush>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="No records" />}>{(rows) => <RecordTable rows={rows} />}</QueryState>
      </Card>
      <p className="mt-3 text-xs text-ink-muted">The lease’s payment terms and renewal dates are tracked on its <Link className="text-accent-strong hover:underline" to="/legal/contracts?type=LEASE">contract</Link>.</p>
    </>
  );
}

export function RegulatoryRecordsPage() {
  const q = useLegalRecords({});
  return (
    <>
      <PageHeader title="Permits & regulatory records" subtitle="State and city permits, staff certifications, employer registrations and tax accounts" />
      <div className="mb-4"><LearnPanel topic="licensesPermits" /></div>
      <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={FileText} compact title="No records" />}>
        {(rows) => (
          <div className="space-y-5">
            {(['PERMIT', 'LICENSE', 'EMPLOYER', 'TAX'] as const).map((kind) => {
              const list = rows.filter((r) => r.kind === kind);
              return list.length ? <Card key={kind} title={KIND_LABELS[kind]} flush><RecordTable rows={list} /></Card> : null;
            })}
          </div>
        )}
      </QueryState>
    </>
  );
}

export function RecordPage() {
  const { id = '' } = useParams();
  const q = useLegalRecord(id);
  const [renewing, setRenewing] = useState(false);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const r = q.data;
  const back = r.kind === 'CORPORATE' ? '/legal/corporate' : '/legal/regulatory';
  return (
    <>
      <Link to={back} className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />{r.kind === 'CORPORATE' ? 'Corporate records' : 'Permits & regulatory'}</Link>
      <PageHeader title={r.title} eyebrow={`${KIND_LABELS[r.kind] ?? r.kind} · ${recordTypeLabel(r.type)}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><RecordStatusBadge status={r.status} />{r.expiresOn && <span className="text-ink-muted">Expires {formatDay(r.expiresOn)}{r.daysToExpiry !== null ? ` (${relDays(r.daysToExpiry)})` : ''}</span>}</span>}
        actions={r.expiresOn && r.status !== 'SUPERSEDED' && <Button variant={r.expiringSoon ? 'primary' : 'secondary'} icon={<RefreshCw className="size-4" />} onClick={() => setRenewing(true)}>Record renewal</Button>} />
      {r.renewedBy && <p className="mb-4 text-sm text-ink-muted">This term has been renewed: <Link className="text-accent-strong hover:underline" to={`/legal/records/${r.renewedBy.id}`}>{r.renewedBy.title}</Link></p>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Record">
            {r.summary && <p className="mb-3 whitespace-pre-line text-sm text-ink">{r.summary}</p>}
            <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <DefRow label="Issued by">{r.issuer}</DefRow>
              <DefRow label="Reference">{r.referenceNumber ?? '—'}</DefRow>
              <DefRow label="Holder">{r.employee ? <Link className="text-accent-strong hover:underline" to={`/employees/${r.employee.id}`}>{r.employee.name}</Link> : r.holder ?? '—'}</DefRow>
              <DefRow label="Issued">{r.issuedOn ? formatDay(r.issuedOn) : '—'}</DefRow>
              <DefRow label="Effective">{r.effectiveOn ? formatDay(r.effectiveOn) : '—'}</DefRow>
              <DefRow label="Expires">{r.expiresOn ? formatDay(r.expiresOn) : 'Does not expire'}</DefRow>
              <DefRow label="Renewal">{r.renewalCadence ? humanize(r.renewalCadence) : '—'}{r.expiresOn ? ` · reminders from ${r.renewalLeadDays} days out` : ''}</DefRow>
            </dl>
          </Card>
          {r.details.length > 0 && (
            <Card title="Details" flush>
              <dl className="divide-y divide-line">{r.details.map((d) => <div key={d.label} className="grid gap-1 px-4 py-2 text-sm sm:grid-cols-3"><dt className="text-ink-muted">{d.label}</dt><dd className="text-ink sm:col-span-2">{d.value}</dd></div>)}</dl>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card title="Document">{r.document ? <Link className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-strong hover:underline" to={`/documents/${r.document.id}`}><FileText className="size-4" />{r.document.title}</Link> : <p className="text-sm text-ink-muted">No document on file.</p>}</Card>
          {r.previousTerms.length > 0 && (
            <Card title="Earlier terms">
              <ul className="space-y-1.5 text-sm">{r.previousTerms.map((t) => <li key={t.id}><Link className="text-accent-strong hover:underline" to={`/legal/records/${t.id}`}>{t.referenceNumber ?? 'Term'}</Link> <span className="text-xs text-ink-muted">{t.issuedOn ? formatDay(t.issuedOn, 'short') : ''} – {t.expiresOn ? formatDay(t.expiresOn, 'short') : ''}</span></li>)}</ul>
            </Card>
          )}
          {r.inspections.length > 0 && (
            <Card title="Inspections under this permit">
              <ul className="space-y-1.5 text-sm">{r.inspections.map((i) => <li key={i.id}><Link className="text-accent-strong hover:underline" to={`/legal/inspections/${i.id}`}>{i.number}</Link> <span className="text-xs text-ink-muted">{formatDay(i.date, 'short')} · {humanize(i.result)}{i.score != null ? ` · ${i.score}` : ''}</span></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
      {renewing && <RenewRecordDialog record={r} onClose={() => setRenewing(false)} />}
    </>
  );
}

const RESULT_TONE = { PASS: 'good', PASS_WITH_VIOLATIONS: 'warning', FAIL: 'critical' } as const;

export function InspectionsPage() {
  const q = useInspections();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title="Regulatory inspections" subtitle="Health department and fire-marshal visits, scores and cited violations"
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Record inspection</Button>} />
      <Card flush>
        <QueryState query={q} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ClipboardCheck} compact title="No inspections recorded" />}>
          {(rows) => (
            <DataTable caption="Inspections" rows={rows} rowKey={(i) => i.id} columns={[
              { key: 'n', header: 'Inspection', cell: (i) => <span><Link className="tabular font-medium text-accent-strong hover:underline" to={`/legal/inspections/${i.id}`}>{i.number}</Link><span className="ml-2 text-ink">{humanize(i.type)}</span></span> },
              { key: 'd', header: 'Date', cell: (i) => formatDay(i.date, 'short') },
              { key: 'a', header: 'Authority', cell: (i) => <span className="text-ink-muted">{i.authority}</span> },
              { key: 's', header: 'Score', numeric: true, cell: (i) => (i.score != null ? i.score : '—') },
              { key: 'v', header: 'Violations', numeric: true, cell: (i) => (i.violations.length ? `${i.violations.length}${i.openViolations ? ` (${i.openViolations} open)` : ''}` : '0') },
              { key: 'r', header: 'Result', cell: (i) => <Badge tone={RESULT_TONE[i.result]}>{humanize(i.result)}</Badge> },
              { key: 'x', header: 'Next expected', cell: (i) => (i.nextExpected ? formatDay(i.nextExpected, 'short') : '—') },
            ]} />
          )}
        </QueryState>
      </Card>
      {adding && <RecordInspectionDialog onClose={() => setAdding(false)} />}
    </>
  );
}

export function InspectionPage() {
  const { id = '' } = useParams();
  const today = useBusinessDate();
  const q = useInspection(id);
  const correct = useLegalMutation((index: number) => legalService.correctViolation(id, index, today));
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const i = q.data;
  return (
    <>
      <Link to="/legal/inspections" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Inspections</Link>
      <PageHeader title={`${humanize(i.type)} inspection · ${formatDay(i.date)}`} eyebrow={`${i.number} · ${i.authority}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Badge tone={RESULT_TONE[i.result]}>{humanize(i.result)}</Badge>{i.score != null && <span className="font-medium text-ink">Score {i.score}/100</span>}</span>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Violations cited" flush>
          {i.violations.length === 0 ? <EmptyState icon={CheckCircle2} compact title="No violations" /> : (
            <ul className="divide-y divide-line">
              {i.violations.map((v, idx) => (
                <li key={idx} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="tabular w-20 text-xs text-ink-muted">{v.code}</span>
                  <span className="min-w-48 flex-1 text-ink">{v.description}</span>
                  <Badge tone={v.severity === 'MINOR' ? 'warning' : 'critical'}>{humanize(v.severity)}</Badge>
                  {v.corrected ? <Badge tone="good"><CheckCircle2 className="size-3" aria-hidden />Corrected {v.correctedOn ? formatDay(v.correctedOn, 'short') : ''}</Badge>
                    : <Button loading={correct.isPending && correct.variables === idx} onClick={() => correct.mutate(idx)}>Mark corrected</Button>}
                </li>
              ))}
            </ul>
          )}
          <div className="px-4 pb-2"><MutationError error={correct.error} /></div>
        </Card>
        <Card title="Inspection">
          <dl className="space-y-1.5">
            <DefRow label="Inspector">{i.inspector ?? '—'}</DefRow>
            <DefRow label="Permit">{i.permit ? <Link className="text-accent-strong hover:underline" to={`/legal/records/${i.permit.id}`}>{i.permit.title}</Link> : '—'}</DefRow>
            <DefRow label="Correct by">{i.followUpDue ? formatDay(i.followUpDue) : '—'}</DefRow>
            <DefRow label="Next expected">{i.nextExpected ? formatDay(i.nextExpected) : '—'}</DefRow>
            <DefRow label="Report">{i.document ? <Link className="text-accent-strong hover:underline" to={`/documents/${i.document.id}`}>View</Link> : '—'}</DefRow>
          </dl>
          {i.notes && <p className="mt-3 text-sm text-ink-muted">{i.notes}</p>}
        </Card>
      </div>
    </>
  );
}
