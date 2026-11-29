/**
 * Pure due-date and reminder rules for the compliance calendar.
 * Simplified for an educational app: confirm real deadlines with each agency.
 */
import type { ReminderStage } from '@ember/shared';
import { addDays, daysBetween } from '../../utils/dates';

/** Fixed list of US federal holidays (observed dates) relevant to the demo timeline. */
export const FEDERAL_HOLIDAYS = new Set([
  '2025-01-01', '2025-01-20', '2025-02-17', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-10-13', '2025-11-11', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-10-12', '2026-11-11', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25', '2027-12-24',
  '2028-01-01', '2028-01-17', '2028-02-21', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-10-09', '2028-11-10', '2028-11-23', '2028-12-25',
]);

const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const isBusinessDay = (day: string) => weekday(day) !== 0 && weekday(day) !== 6 && !FEDERAL_HOLIDAYS.has(day);

/** A deadline on a weekend or federal holiday moves to the next business day. */
export function rollToBusinessDay(day: string): string {
  let d = day;
  while (!isBusinessDay(d)) d = addDays(d, 1);
  return d;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => {
  // Normalize month overflow (m may be 13+).
  const yy = y + Math.floor((m - 1) / 12);
  const mm = ((m - 1) % 12) + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${pad(mm)}-${pad(Math.min(d, last))}`;
};

/**
 * Nominal (unrolled) due date of the next occurrence after one due on `prevNominal`.
 * - DAY_15 / DAY_20: monthly, on that day of the following month (941 deposits, sales tax).
 * - QUARTER_END_PLUS_1: last day of the month after each quarter (Apr 30, Jul 31, Oct 31, Jan 31).
 * - ANNUAL_FIXED: same month and day next year.
 */
export function nextNominalDue(rule: string, prevNominal: string): string {
  const [y, m, d] = prevNominal.split('-').map(Number) as [number, number, number];
  switch (rule) {
    case 'DAY_15': return ymd(y, m + 1, 15);
    case 'DAY_20': return ymd(y, m + 1, 20);
    case 'QUARTER_END_PLUS_1': return ymd(y, m + 3, 31);
    case 'ANNUAL_FIXED': return ymd(y + 1, m, d);
    default: throw new Error(`Unknown filing rule ${rule}`);
  }
}

/** The nominal date a rolled due date came from (undo a weekend/holiday roll for rule-based dates). */
export function nominalFor(rule: string, rolledDue: string): string {
  const [y, m, d] = rolledDue.split('-').map(Number) as [number, number, number];
  switch (rule) {
    case 'DAY_15': return d >= 15 && d < 22 ? ymd(y, m, 15) : ymd(y, m - 1, 15);
    case 'DAY_20': return d >= 20 ? ymd(y, m, 20) : ymd(y, m - 1, 20);
    case 'QUARTER_END_PLUS_1': return d <= 7 ? ymd(y, m - 1, 31) : ymd(y, m, 31);
    default: return rolledDue;
  }
}

/** Next due date (rolled to a business day) after a filing that was due on `prevDue`. */
export function nextFilingDue(rule: string, prevDue: string): string {
  return rollToBusinessDay(nextNominalDue(rule, nominalFor(rule, prevDue)));
}

/** Simple recurrence for renewals without a filing rule. */
export function nextByRecurrence(recurrence: string, prevDue: string): string | null {
  const [y, m, d] = prevDue.split('-').map(Number) as [number, number, number];
  switch (recurrence) {
    case 'MONTHLY': return ymd(y, m + 1, d);
    case 'QUARTERLY': return ymd(y, m + 3, d);
    case 'ANNUAL': return ymd(y + 1, m, d);
    case 'BIENNIAL': return ymd(y + 2, m, d);
    case 'FIVE_YEARS': return ymd(y + 5, m, d);
    default: return null;
  }
}

/**
 * How urgent a dated obligation is today. `leadDays` is when it first shows (UPCOMING);
 * DUE_SOON is the final 14 days (7 for monthly filings).
 */
export function reminderStage(due: string, today: string, leadDays: number, soonDays = 14): ReminderStage {
  const days = daysBetween(today, due);
  if (days < 0) return 'OVERDUE';
  if (days === 0) return 'DUE_TODAY';
  if (days <= soonDays) return 'DUE_SOON';
  if (days <= leadDays) return 'UPCOMING';
  return 'NONE';
}

/** Reminder windows by kind of obligation. */
export const REMINDER_WINDOWS: Record<string, { lead: number; soon: number }> = {
  FILING: { lead: 30, soon: 7 },
  RENEWAL: { lead: 60, soon: 30 },
  CONTRACT: { lead: 90, soon: 30 },
  INSPECTION: { lead: 30, soon: 7 },
  REVIEW: { lead: 30, soon: 7 },
};
