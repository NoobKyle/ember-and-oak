import { Building2, CalendarClock, FileSignature, ShieldCheck, Stethoscope } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnPanel } from '@/components/ui/LearnTip';
import { PageHeader } from '@/components/ui/PageHeader';
import { useLegalOverview } from '@/hooks/useLegal';
import { formatDay, formatMoney, humanize } from '@/utils/format';
import { DefRow } from '@/features/operations/components/common';
import { KIND_LABELS, relDays, SOURCE_LABELS, StageBadge } from '../components/common';

export function LegalOverviewPage() {
  const q = useLegalOverview();
  const o = q.data;
  return (
    <>
      <PageHeader title="Legal & compliance" subtitle="Corporate records, permits and licenses, inspections, contracts, insurance and every deadline in one calendar" />
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!o ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard size="sm" icon={CalendarClock} label="Deadlines, next 90 days" value={String(o.calendar.next90)} footnote={o.calendar.overdue ? <span className="font-medium text-critical">{o.calendar.overdue} overdue</span> : `${o.calendar.dueSoon} due soon`} href="/legal/calendar" />
            <KpiCard size="sm" icon={ShieldCheck} label="Insurance premiums" value={formatMoney(o.insurance.annualPremiumCents)} footnote={o.insurance.nextExpiry ? `${o.insurance.policies} policies · renew by ${formatDay(o.insurance.nextExpiry, 'short')}` : `${o.insurance.policies} policies`} href="/legal/insurance" />
            <KpiCard size="sm" icon={FileSignature} label="Active contracts" value={String(o.contracts.active)} footnote={`${formatMoney(o.contracts.annualValueCents)} a year · ${o.contracts.expiring.length} expiring`} href="/legal/contracts" />
            <KpiCard size="sm" icon={Stethoscope} label="Latest health inspection" value={o.inspections.latestHealth?.score != null ? `${o.inspections.latestHealth.score}/100` : '—'} footnote={o.inspections.latestHealth ? `${formatDay(o.inspections.latestHealth.date, 'short')} · ${o.inspections.openViolations} open violations` : undefined} href="/legal/inspections" />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Coming up" flush action={<Link to="/legal/calendar" className="text-xs font-medium text-accent-strong hover:underline">Full calendar</Link>}>
              <ul className="divide-y divide-line">
                {o.calendar.upcoming.map((e) => (
                  <li key={e.id}>
                    <Link to={e.link} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-surface-muted">
                      <span className="tabular w-20 shrink-0 text-xs text-ink-muted">{formatDay(e.dueDate, 'short')}</span>
                      <span className="min-w-48 flex-1"><span className="block text-sm font-medium text-ink">{e.title}</span><span className="text-xs text-ink-muted">{SOURCE_LABELS[e.source]}{e.authority ? ` · ${e.authority}` : ''} · {relDays(e.daysUntil)}</span></span>
                      <StageBadge stage={e.stage} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title={<span className="inline-flex items-center gap-1.5"><Building2 className="size-4 text-ink-subtle" aria-hidden />The entity</span>}>
              <dl className="space-y-1.5">
                <DefRow label="Legal name">{o.entity.legalName}</DefRow>
                <DefRow label="Entity">{o.entity.formationState} {o.entity.entityType} · {humanize(o.entity.ownership)}</DefRow>
                <DefRow label="Formed">{o.entity.formedOn ? formatDay(o.entity.formedOn) : '—'}</DefRow>
                <DefRow label="EIN">{o.entity.ein ?? '—'}</DefRow>
              </dl>
              <ul className="mt-3 space-y-1 text-sm">
                {Object.entries(o.records.byKind).map(([k, n]) => <li key={k} className="flex justify-between"><Link className="text-accent-strong hover:underline" to={k === 'CORPORATE' ? '/legal/corporate' : '/legal/regulatory'}>{KIND_LABELS[k] ?? humanize(k)}</Link><span className="tabular text-ink-muted">{n}</span></li>)}
              </ul>
            </Card>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <LearnPanel topic="complianceDeadlines" />
            <LearnPanel topic="licensesPermits" />
            <LearnPanel topic="riskManagement" />
          </div>
        </>
      )}
    </>
  );
}
