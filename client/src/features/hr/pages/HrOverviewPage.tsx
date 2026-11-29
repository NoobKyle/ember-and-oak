import { HR_PAYROLL_DISCLAIMER } from '@ember/shared';
import { CalendarClock, ClipboardCheck, Clock, Plane, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data/DataTable';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnTip } from '@/components/ui/LearnTip';
import { Money } from '@/components/ui/Money';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useHrOverview } from '@/hooks/useHr';
import { formatDay, formatMoney } from '@/utils/format';

const MILESTONE_TONES: Record<string, 'info' | 'good' | 'warning' | 'accent' | 'neutral'> = {
  START_DATE: 'accent', NINETY_DAY: 'info', ANNIVERSARY: 'good', REVIEW: 'warning', CERTIFICATION: 'neutral',
};

export function HrOverviewPage() {
  const q = useHrOverview();
  const o = q.data;
  return (
    <>
      <PageHeader title="People" subtitle="Headcount, payroll and the HR to-do list"
        actions={<ButtonLink to="/employees/new" variant="primary" icon={<UserPlus className="size-4" />}>Add employee</ButtonLink>} />
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!o ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard size="sm" icon={Users} label="Total employees" value={String(o.headcount.total)} footnote={o.headcount.onboarding ? `incl. ${o.headcount.onboarding} onboarding` : undefined} href="/employees/directory" />
            <KpiCard size="sm" icon={UserCheck} label="Active" value={String(o.headcount.active)} footnote={o.headcount.onLeave ? `${o.headcount.onLeave} on leave` : 'None on leave'} href="/employees/directory?status=ACTIVE" />
            <KpiCard size="sm" icon={Clock} label="Full-time" value={String(o.headcount.fullTime)} />
            <KpiCard size="sm" icon={Clock} label="Part-time" value={String(o.headcount.partTime)} footnote={o.headcount.seasonal ? `+ ${o.headcount.seasonal} seasonal` : undefined} />
            <KpiCard size="sm" icon={Wallet} label={`Payroll expense · ${o.monthlyPayroll.label.split(' ')[0]}`} value={formatMoney(o.monthlyPayroll.totalCents)}
              footnote={<span>wages {formatMoney(o.monthlyPayroll.wagesCents)} + taxes {formatMoney(o.monthlyPayroll.employerTaxesCents)}</span>} href="/finance/reports/income-statement" />
            <KpiCard size="sm" icon={CalendarClock} label="Reviews due (30 days)" value={String(o.reviews.length)} footnote={o.reviews.some((r) => r.overdue) ? <span className="font-medium text-critical">{o.reviews.filter((r) => r.overdue).length} overdue</span> : undefined} />
            <KpiCard size="sm" icon={Plane} label="Pending time off" value={String(o.pendingLeave)} href="/employees/time-off" />
            <KpiCard size="sm" icon={ClipboardCheck} label="Timesheets to approve" value={String(o.pendingTimesheets)} href="/employees/timesheets" />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card title="Upcoming reviews" description="Due in the next 30 days, or overdue" flush>
              {o.reviews.length === 0 ? <EmptyState icon={CalendarClock} compact title="No reviews due" /> : (
                <ul className="divide-y divide-line">
                  {o.reviews.map((r) => (
                    <li key={r.employeeId}>
                      <Link to={`/employees/${r.employeeId}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-muted">
                        <span><span className="block text-sm font-medium text-ink">{r.name}</span><span className="block text-xs text-ink-muted">{r.jobTitle}</span></span>
                        <span className={`text-right text-xs ${r.overdue ? 'font-medium text-critical' : 'text-ink-muted'}`}>{r.overdue ? 'Overdue · ' : ''}{formatDay(r.dueDate, 'short')}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Upcoming milestones" description="Next six months" flush>
              {o.milestones.length === 0 ? <EmptyState icon={CalendarClock} compact title="Nothing coming up" /> : (
                <ul className="divide-y divide-line">
                  {o.milestones.map((m, i) => (
                    <li key={`${m.employeeId}-${m.type}-${i}`}>
                      <Link to={`/employees/${m.employeeId}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-muted">
                        <span className="w-14 shrink-0 text-xs tabular text-ink-muted">{formatDay(m.date, 'short')}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm text-ink">{m.name}</span><span className="block text-xs text-ink-muted">{m.detail}</span></span>
                        <Badge tone={MILESTONE_TONES[m.type] ?? 'neutral'}>{m.type === 'START_DATE' ? 'Start' : m.type === 'NINETY_DAY' ? '90 days' : m.type.charAt(0) + m.type.slice(1).toLowerCase()}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title={<span className="inline-flex items-center gap-1">Recent payroll <LearnTip topic="employerCosts" /></span>} flush
              action={<Link to="/employees/payroll" className="text-xs font-medium text-accent-strong hover:underline">All runs</Link>}>
              <DataTable dense caption="Recent payroll runs" rows={o.recentRuns} rowKey={(r) => r.id} columns={[
                { key: 'p', header: 'Pay date', cell: (r) => <Link to={`/employees/payroll/${r.id}`} className="text-accent-strong hover:underline">{formatDay(r.payDate, 'short')}</Link> },
                { key: 'g', header: 'Gross', numeric: true, cell: (r) => <Money cents={r.grossCents} decimals={false} /> },
                { key: 'c', header: 'Employer cost', numeric: true, cell: (r) => <Money cents={r.employerCostCents} decimals={false} /> },
                { key: 's', header: '', cell: (r) => <StatusBadge status={r.status} /> },
              ]} />
            </Card>
          </div>
          <p className="mt-5 text-xs text-ink-subtle">{HR_PAYROLL_DISCLAIMER}</p>
        </>
      )}
    </>
  );
}
