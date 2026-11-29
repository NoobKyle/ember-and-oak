import { AlertTriangle, ClipboardCheck, ClipboardList, FileWarning, ListTodo, Plus, Thermometer, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { axisProps, CHART, SERIES } from '@/components/charts/chartTheme';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage } from '@/components/ui/Feedback';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/KpiCard';
import { LearnPanel } from '@/components/ui/LearnTip';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useOpsOverview } from '@/hooks/useOperations';
import { formatDay, humanize } from '@/utils/format';
import { MaintenanceStatusBadge } from '@/features/inventory/components/common';
import { DoneBy, IncidentLink, IncidentStatusBadge, RunStatusBadge, SeverityTag } from '../components/common';
import { ReportIncidentDialog } from '../components/IncidentDialogs';
import type { OpsOverview } from '../types';

const MAINT_ORDER = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS', 'RESOLVED'];

export function OperationsOverviewPage() {
  const q = useOpsOverview();
  const o = q.data;
  const [reporting, setReporting] = useState(false);
  return (
    <>
      <PageHeader title="Operations" subtitle="Daily checklists and logs, assigned work, maintenance and incidents"
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink to="/operations/maintenance?new=1" icon={<Wrench className="size-4" />}>Maintenance request</ButtonLink>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setReporting(true)}>Report incident</Button>
          </span>
        } />
      <div className="mb-4"><LearnPanel topic="whySops" /></div>
      {q.isError && <ErrorMessage error={q.error} onRetry={() => q.refetch()} />}
      {!o ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <KpiCardSkeleton key={i} size="sm" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiCard size="sm" icon={ListTodo} label="Open tasks" value={String(o.tasks.open)} footnote="Assigned operational work" href="/operations/tasks" />
            <KpiCard size="sm" icon={AlertTriangle} label="Overdue tasks" value={String(o.tasks.overdue)} footnote={o.tasks.overdue ? <span className="font-medium text-critical">Past due date</span> : 'None overdue'} href="/operations/tasks?overdue=1" />
            <KpiCard size="sm" icon={Wrench} label="Outstanding maintenance" value={String(o.maintenance.outstanding)} footnote={o.maintenance.overdue ? <span className="font-medium text-critical">{o.maintenance.overdue} overdue · {o.maintenance.highPriority} high</span> : `${o.maintenance.highPriority} high priority`} href="/operations/maintenance" />
            <KpiCard size="sm" icon={Thermometer} label="Equipment out of range" value={String(o.equipment.outOfRange)} footnote={`${o.equipment.readings.length} units on the temperature log`} />
            <KpiCard size="sm" icon={ClipboardCheck} label="Checklists done today" value={`${o.checklists.completedToday} of ${o.checklists.today.length}`} footnote={o.checklists.weekRate !== null ? `${o.checklists.weekRate}% completed this week` : undefined} href="/operations/checklists" />
            <KpiCard size="sm" icon={FileWarning} label="Open incidents" value={String(o.incidents.open)} footnote={o.incidents.highOpen ? <span className="font-medium text-critical">{o.incidents.highOpen} high severity</span> : 'None high severity'} href="/operations/incidents" />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Today’s checklists" flush action={<Link to="/operations/checklists" className="text-xs font-medium text-accent-strong hover:underline">All checklists</Link>}>
              <ul className="divide-y divide-line">
                {o.checklists.today.map((c) => (
                  <li key={c.id}>
                    <Link to={`/operations/checklists/${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-surface-muted">
                      <span className="min-w-40 flex-1 text-sm font-medium text-ink">{c.name}</span>
                      <Progress percent={c.percent} />
                      <RunStatusBadge status={c.status} />
                      {c.outOfRange > 0 && <Badge tone="critical"><Thermometer className="size-3" aria-hidden />{c.outOfRange} out of range</Badge>}
                      <span className="w-full text-xs sm:w-auto">{c.completedBy ? <DoneBy person={c.completedBy} at={c.completedAt} /> : <span className="text-ink-subtle">Assigned to {c.assignedTo?.name ?? '—'}</span>}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Maintenance requests" flush action={<Link to="/operations/maintenance" className="text-xs font-medium text-accent-strong hover:underline">Open list</Link>}>
              <ul className="divide-y divide-line">
                {MAINT_ORDER.map((s) => (
                  <li key={s}>
                    <Link to={`/operations/maintenance?status=${s}`} className="flex items-center justify-between px-4 py-2 text-sm hover:bg-surface-muted">
                      <MaintenanceStatusBadge status={s} /><span className="tabular font-medium text-ink">{o.maintenance.byStatus[s] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <EquipmentCard o={o} className="lg:col-span-2" />
            <Card title="Inspections" flush description="Equipment and fire-safety inspections on the maintenance schedule">
              {o.inspections.length === 0 ? <EmptyState icon={ClipboardList} compact title="No inspections scheduled" /> : (
                <ul className="divide-y divide-line">
                  {o.inspections.map((i) => (
                    <li key={i.id}>
                      <Link to={`/operations/maintenance/${i.id}`} className="block px-4 py-2 hover:bg-surface-muted">
                        <span className="flex items-center justify-between gap-2 text-sm"><span className="font-medium text-ink">{i.title}</span>{i.result ? <Badge tone={i.result === 'PASS' ? 'good' : 'critical'}>{humanize(i.result)}</Badge> : <MaintenanceStatusBadge status={i.status} />}</span>
                        <span className={`text-xs ${i.isOverdue ? 'font-medium text-critical' : 'text-ink-muted'}`}>{i.completedOn ? `Done ${formatDay(i.completedOn, 'short')}` : `Due ${formatDay(i.dueDate, 'short')}`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-line px-4 py-2 text-xs text-ink-muted">Health and fire-marshal inspections are recorded under <Link className="text-accent-strong hover:underline" to="/legal/inspections">Legal &amp; Compliance</Link>.</p>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <WeekChart o={o} state={q} className="lg:col-span-2" />
            <Card title="Recent incidents" flush action={<Link to="/operations/incidents" className="text-xs font-medium text-accent-strong hover:underline">All incidents</Link>}>
              <ul className="divide-y divide-line">
                {o.incidents.recent.map((i) => (
                  <li key={i.id} className="px-4 py-2">
                    <IncidentLink id={i.id} number={i.number} title={i.title} />
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"><SeverityTag severity={i.severity} /><IncidentStatusBadge status={i.status} />{formatDay(i.occurredAt.slice(0, 10), 'short')}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          {o.sops.reviewsOverdue > 0 && (
            <p className="mt-5 text-sm text-ink-muted"><AlertTriangle className="mr-1 inline size-4 text-warning" aria-hidden />{o.sops.reviewsOverdue} SOP review{o.sops.reviewsOverdue === 1 ? ' is' : 's are'} overdue. <Link className="font-medium text-accent-strong hover:underline" to="/operations/sops">Review SOPs</Link></p>
          )}
        </>
      )}
      {reporting && <ReportIncidentDialog onClose={() => setReporting(false)} />}
    </>
  );
}

function Progress({ percent }: { percent: number }) {
  return (
    <span className="flex w-28 items-center gap-2" aria-label={`${percent}% complete`}>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted"><span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} /></span>
      <span className="tabular w-8 text-right text-xs text-ink-muted">{percent}%</span>
    </span>
  );
}

function EquipmentCard({ o, className }: { o: OpsOverview; className?: string }) {
  return (
    <Card className={className} title="Equipment temperature status" description="Latest reading per unit from the equipment log · coolers 33–41°F, freezer 0°F or below" flush>
      <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
        {o.equipment.readings.map((r) => (
          <li key={r.asset.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:border-b sm:border-line">
            <span className="min-w-0">
              <Link to={`/inventory/assets/${r.asset.id}`} className="block truncate text-sm font-medium text-ink hover:text-accent-strong hover:underline">{r.asset.name}</Link>
              <span className="text-xs text-ink-muted">{r.asset.assetTag}{r.exceptions7d > 0 && <span className="text-critical"> · {r.exceptions7d} out-of-range in 7 days</span>}</span>
            </span>
            <span className="text-right">
              <span className={`tabular block text-lg font-semibold ${r.outOfRange ? 'text-critical' : 'text-ink'}`}>{r.value ?? '—'}{r.value !== null && r.unit}</span>
              {r.outOfRange ? <Badge tone="critical"><AlertTriangle className="size-3" aria-hidden />Out of range</Badge> : <Badge tone="good">In range</Badge>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function WeekChart({ o, state, className }: { o: OpsOverview; state: Parameters<typeof ChartCard>[0]['state']; className?: string }) {
  const rows = o.checklists.week.map((d) => ({ ...d, label: formatDay(d.date, 'short'), rate: d.total ? Math.round((d.completed / d.total) * 100) : null }));
  return (
    <ChartCard className={className} title="Checklists completed, last 7 days" subtitle="Share of each day’s checklists signed off · closed days have none" height={220} state={state} isEmpty={rows.every((r) => r.total === 0)}
      table={{ caption: 'Checklist completion by day', rows, rowKey: (r) => r.date, columns: [
        { key: 'd', header: 'Day', cell: (r) => r.label },
        { key: 'c', header: 'Completed', numeric: true, cell: (r) => `${r.completed} of ${r.total}` },
        { key: 'r', header: 'Rate', numeric: true, cell: (r) => (r.rate === null ? 'Closed' : `${r.rate}%`) },
      ] }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => `${v}%`} width={40} />
          <Tooltip cursor={{ fill: CHART.cursor }} content={({ active, payload }) => {
            const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
            if (!r) return null;
            return <ChartTooltip title={r.label} rows={[{ label: 'Completed', value: r.rate === null ? 'Closed' : `${r.rate}%`, color: SERIES.copper, emphasis: true }, { label: 'Checklists', value: `${r.completed} of ${r.total}` }]} />;
          }} />
          <Bar dataKey="rate" fill={SERIES.copper} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
