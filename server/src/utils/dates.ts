/** Calendar helpers for business rules. Days are "YYYY-MM-DD" strings in UTC. */

export const toIsoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** Noon UTC keeps the calendar day stable in America/Chicago. */
export const fromIsoDay = (day: string): Date => new Date(`${day}T12:00:00.000Z`);

export function addDays(day: string, n: number): string {
  const d = fromIsoDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toIsoDay(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((fromIsoDay(to).getTime() - fromIsoDay(from).getTime()) / 86_400_000);
}

export const monthOf = (day: string): string => day.slice(0, 7);

export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return toIsoDay(new Date(Date.UTC(y, m, 0, 12)));
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  return toIsoDay(d).slice(0, 7);
}

export function monthLabel(month: string, style: 'long' | 'short' = 'long'): string {
  const d = fromIsoDay(`${month}-15`);
  return style === 'long'
    ? d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
}

/** End of a day as epoch ms, for "on or before this date" comparisons against stored timestamps. */
export const endOfDayMs = (day: string): number => new Date(`${day}T23:59:59.999Z`).getTime();
