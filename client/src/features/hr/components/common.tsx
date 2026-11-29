import { minutesToClock } from '@ember/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { TabNav } from '@/components/ui/Navigation';
import { humanize } from '@/utils/format';
import type { Attendance } from '../types';

export const HR_TABS = [
  { to: '/employees', label: 'Overview', end: true },
  { to: '/employees/directory', label: 'Directory' },
  { to: '/employees/payroll', label: 'Payroll' },
  { to: '/employees/schedule', label: 'Schedule' },
  { to: '/employees/timesheets', label: 'Timesheets' },
  { to: '/employees/time-off', label: 'Time off' },
  { to: '/employees/documents', label: 'Documents' },
];

export function HrTabs() {
  return <div className="print:hidden"><TabNav items={HR_TABS} label="HR sections" /></div>;
}

/** 450 → "7h 30m"; 0 → "0h". */
export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${String(r).padStart(2, '0')}m` : `${h}h`;
}

/** 390 → "6:30 AM". */
export function formatClock(m: number): string {
  const [hh, mm] = minutesToClock(m).split(':').map(Number) as [number, number];
  const suffix = hh >= 12 && hh < 24 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

export const formatRange = (start: number, end: number) => `${formatClock(start)}–${formatClock(end)}`;

const ATTENDANCE: Record<Attendance, { label: string; tone: BadgeTone }> = {
  ON_TIME: { label: 'On time', tone: 'good' },
  LATE: { label: 'Late', tone: 'warning' },
  LEFT_EARLY: { label: 'Left early', tone: 'warning' },
  ABSENT: { label: 'Absent', tone: 'critical' },
  UNSCHEDULED: { label: 'Unscheduled', tone: 'info' },
  ON_LEAVE: { label: 'On leave', tone: 'neutral' },
  UPCOMING: { label: 'Upcoming', tone: 'neutral' },
};

export function AttendanceBadge({ value }: { value: Attendance }) {
  const a = ATTENDANCE[value];
  return <Badge tone={a.tone}>{a.label}</Badge>;
}

export function OvertimeBadge() {
  return <Badge tone="serious">Overtime</Badge>;
}

export const employmentLabel = (t: string) => ({ FULL_TIME: 'Full-time', PART_TIME: 'Part-time', SEASONAL: 'Seasonal' }[t] ?? humanize(t));

export function EmployeeLink({ id, name }: { id: string; name: string }) {
  return <Link to={`/employees/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{name}</Link>;
}

/** Monday of the week containing `day`. */
export function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function shiftWeek(week: string, weeks: number): string {
  const d = new Date(`${week}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}

export function Initials({ name, className = 'size-9 text-xs' }: { name: string; className?: string }) {
  const parts = name.split(' ');
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-brown font-semibold text-white ${className}`} aria-hidden>
      {(parts[0]?.[0] ?? '') + (parts.at(-1)?.[0] ?? '')}
    </span>
  );
}

/** Very small markdown renderer for fictional documents: headings, lists, bold, paragraphs. */
export function MarkdownView({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split('\n');
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`ul-${blocks.length}`} className="my-2 list-disc space-y-1 pl-5">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('- ')) { list.push(line.slice(2)); continue; }
    flush();
    if (!line.trim()) continue;
    if (line.startsWith('# ')) blocks.push(<h1 key={blocks.length} className="mb-3 text-xl font-semibold text-ink">{line.slice(2)}</h1>);
    else if (line.startsWith('## ')) blocks.push(<h2 key={blocks.length} className="mb-1 mt-5 text-sm font-semibold uppercase tracking-wide text-ink-muted">{line.slice(3)}</h2>);
    else blocks.push(<p key={blocks.length} className="my-2 leading-relaxed">{inline(line.replace(/ {2}$/, ''))}</p>);
  }
  flush();
  return <div className="max-w-3xl text-sm text-ink">{blocks}</div>;
}

function inline(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, i) =>
    part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('*') && part.length > 2 ? <em key={i} className="text-ink-muted">{part.slice(1, -1)}</em> : part,
  );
}
