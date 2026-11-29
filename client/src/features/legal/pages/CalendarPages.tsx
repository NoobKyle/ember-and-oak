import { ArrowLeft, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorMessage, QueryState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { SelectInput } from '@/components/ui/Fields';
import { LearnPanel } from '@/components/ui/LearnTip';
import { Segmented } from '@/components/ui/Navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useCalendar, useFiling } from '@/hooks/useLegal';
import { formatDay, humanize } from '@/utils/format';
import { useBusinessDate } from '@/features/finance/components/common';
import { DefRow } from '@/features/operations/components/common';
import { relDays, SOURCE_LABELS, StageBadge } from '../components/common';
import { MarkFiledDialog, NewFilingDialog } from '../components/LegalDialogs';
import type { CalendarEntry, CalendarSource } from '../types';

const monthKey = (d: string) => d.slice(0, 7);
const shiftMonth = (m: string, n: number) => {
  const [y, mm] = m.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mm - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthTitle = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const STAGE_DOT: Record<string, string> = { OVERDUE: 'bg-critical', DUE_TODAY: 'bg-serious', DUE_SOON: 'bg-warning', UPCOMING: 'bg-info', NONE: 'bg-ink-subtle', DONE: 'bg-good' };

export function CalendarPage() {
  const today = useBusinessDate();
  const [view, setView] = useState<'agenda' | 'month'>('agenda');
  const [source, setSource] = useState<CalendarSource | ''>('');
  const [month, setMonth] = useState(monthKey(today));
  const [adding, setAdding] = useState(false);
  const cal = useCalendar({ source: source || undefined, from: shiftMonth(monthKey(today), -1) + '-01', to: shiftMonth(monthKey(today), 13) + '-01', includeDone: true });
  return (
    <>
      <PageHeader title="Compliance calendar" subtitle="Filings, permit and license renewals, insurance, contract notice deadlines, inspections and SOP reviews. Reminders go to the notification bell and the dashboard."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add deadline</Button>} />
      <div className="mb-4"><LearnPanel topic="complianceDeadlines" /></div>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <Segmented label="View" value={view} onChange={setView} options={[{ value: 'agenda', label: 'Agenda' }, { value: 'month', label: 'Month' }]} />
          <SelectInput aria-label="Source" className="w-auto" value={source} onChange={(e) => setSource(e.target.value as CalendarSource | '')}>
            <option value="">Everything</option>{(Object.keys(SOURCE_LABELS) as CalendarSource[]).map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
          </SelectInput>
          {view === 'month' && (
            <span className="ml-auto flex items-center gap-1">
              <Button variant="ghost" aria-label="Previous month" icon={<ChevronLeft className="size-4" />} onClick={() => setMonth(shiftMonth(month, -1))} />
              <span className="w-36 text-center text-sm font-medium text-ink">{monthTitle(month)}</span>
              <Button variant="ghost" aria-label="Next month" icon={<ChevronRight className="size-4" />} onClick={() => setMonth(shiftMonth(month, 1))} />
            </span>
          )}
        </div>
        <QueryState query={cal} loading={<Spinner className="p-4" />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={CalendarClock} compact title="Nothing scheduled" />}>
          {(rows) => (view === 'agenda' ? <Agenda rows={rows} today={today} /> : <MonthGrid rows={rows} month={month} today={today} />)}
        </QueryState>
      </Card>
      {adding && <NewFilingDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function Agenda({ rows, today }: { rows: CalendarEntry[]; today: string }) {
  const visible = rows.filter((e) => !e.done || e.dueDate >= today.slice(0, 8) + '01');
  const groups = useMemo(() => {
    const out = new Map<string, CalendarEntry[]>();
    for (const e of visible) {
      const k = e.stage === 'OVERDUE' ? 'overdue' : monthKey(e.dueDate);
      out.set(k, [...(out.get(k) ?? []), e]);
    }
    return [...out.entries()];
  }, [visible]);
  return (
    <div>
      {groups.map(([k, list]) => (
        <section key={k}>
          <h3 className={`border-b border-line bg-surface-muted px-4 py-1.5 text-xs font-medium uppercase tracking-wide ${k === 'overdue' ? 'text-critical' : 'text-ink-muted'}`}>{k === 'overdue' ? 'Overdue' : monthTitle(k)}</h3>
          <ul className="divide-y divide-line">
            {list.map((e) => (
              <li key={e.id}>
                <Link to={e.link} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-surface-muted">
                  <span className="tabular w-20 shrink-0 text-xs text-ink-muted">{formatDay(e.dueDate, 'short')}</span>
                  <span className="min-w-56 flex-1">
                    <span className={`block text-sm font-medium ${e.done ? 'text-ink-muted line-through' : 'text-ink'}`}>{e.title}</span>
                    <span className="text-xs text-ink-muted">{SOURCE_LABELS[e.source]}{e.authority ? ` · ${e.authority}` : ''}{!e.done && ` · ${relDays(e.daysUntil)}`}</span>
                  </span>
                  <StageBadge stage={e.stage} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MonthGrid({ rows, month, today }: { rows: CalendarEntry[]; month: string; today: string }) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of rows) byDay.set(e.dueDate, [...(byDay.get(e.dueDate) ?? []), e]);
  const listed = rows.filter((e) => monthKey(e.dueDate) === month);
  return (
    <>
      <div className="hidden grid-cols-7 border-b border-line text-xs sm:grid" role="grid" aria-label={monthTitle(month)}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} role="columnheader" className="border-r border-line bg-surface-muted px-2 py-1 font-medium text-ink-muted last:border-r-0">{d}</div>)}
        {cells.map((d, i) => (
          <div key={i} role="gridcell" className={`min-h-24 border-r border-t border-line p-1.5 last:border-r-0 ${d === today ? 'bg-accent-soft/40' : ''}`}>
            {d && <span className={`tabular text-xs ${d === today ? 'font-semibold text-accent-strong' : 'text-ink-subtle'}`}>{Number(d.slice(8))}</span>}
            <ul className="mt-1 space-y-1">
              {(d ? byDay.get(d) ?? [] : []).map((e) => (
                <li key={e.id}><Link to={e.link} title={e.title} className="flex items-start gap-1 rounded px-1 py-0.5 hover:bg-surface-muted"><span className={`mt-1 size-1.5 shrink-0 rounded-full ${STAGE_DOT[e.stage]}`} aria-hidden /><span className={`line-clamp-2 ${e.done ? 'text-ink-subtle line-through' : 'text-ink'}`}>{e.title}</span></Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="sm:hidden">
        {listed.length === 0 ? <EmptyState icon={List} compact title="Nothing this month" /> : <Agenda rows={listed} today={today} />}
      </div>
    </>
  );
}

export function FilingPage() {
  const { id = '' } = useParams();
  const q = useFiling(id);
  const [filing, setFiling] = useState(false);
  if (q.isError) return <ErrorMessage error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const f = q.data;
  return (
    <>
      <Link to="/legal/calendar" className="mb-2 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" />Compliance calendar</Link>
      <PageHeader title={f.title} eyebrow={`${humanize(f.category)} · ${f.authority}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StageBadge stage={f.stage} /><span className="text-ink-muted">Due {formatDay(f.dueDate)}{f.status === 'UPCOMING' ? ` · ${relDays(f.daysUntil)}` : ''}</span></span>}
        actions={f.status === 'UPCOMING' && <Button variant="primary" icon={<CheckCircle2 className="size-4" />} onClick={() => setFiling(true)}>Mark filed</Button>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Details">
          {f.description && <p className="mb-3 text-sm text-ink">{f.description}</p>}
          <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <DefRow label="Status"><StatusBadge status={f.status} /></DefRow>
            <DefRow label="Repeats">{f.recurrence ? humanize(f.recurrence) : 'One time'}</DefRow>
            <DefRow label="Filed">{f.completedOn ? `${formatDay(f.completedOn)}${f.completedBy ? ` by ${f.completedBy.name}` : ''}` : '—'}</DefRow>
            <DefRow label="Confirmation">{f.confirmationRef ?? '—'}</DefRow>
            <DefRow label="Document">{f.document ? <Link className="text-accent-strong hover:underline" to={`/documents/${f.document.id}`}>{f.document.title}</Link> : '—'}</DefRow>
          </dl>
          {f.notes && <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-sm">{f.notes}</p>}
        </Card>
        <Card title="Filing history">
          <ul className="space-y-2 text-sm">
            {f.previous && <li><span className="text-xs text-ink-subtle">Previous</span><Link className="block text-accent-strong hover:underline" to={`/legal/compliance/${f.previous.id}`}>{f.previous.title}</Link><span className="text-xs text-ink-muted">Filed {f.previous.completedOn ? formatDay(f.previous.completedOn, 'short') : '—'}{f.previous.confirmationRef ? ` · ${f.previous.confirmationRef}` : ''}</span></li>}
            {f.next && <li><span className="text-xs text-ink-subtle">Next</span><Link className="block text-accent-strong hover:underline" to={`/legal/compliance/${f.next.id}`}>{f.next.title}</Link><span className="text-xs text-ink-muted">Due {formatDay(f.next.dueDate, 'short')} <Badge tone="info">{humanize(f.next.status)}</Badge></span></li>}
            {!f.previous && !f.next && <li className="text-ink-muted">No linked periods.</li>}
          </ul>
        </Card>
      </div>
      {filing && <MarkFiledDialog filing={f} onClose={() => setFiling(false)} />}
    </>
  );
}
