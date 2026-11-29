/**
 * Calendar helpers for the simulation. Days are ISO strings ("2025-06-07");
 * they become Date objects at noon UTC so the calendar day is the same in
 * America/Chicago and UTC.
 */

export type IsoDay = string;

export const toDate = (day: IsoDay): Date => new Date(`${day}T12:00:00.000Z`);

const fromDate = (d: Date): IsoDay => d.toISOString().slice(0, 10);

export function addDays(day: IsoDay, n: number): IsoDay {
  const d = toDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fromDate(d);
}

export function addMonths(day: IsoDay, n: number): IsoDay {
  const [y, m, dd] = day.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
  target.setUTCDate(Math.min(dd, lastDay));
  return fromDate(target);
}

/** 0 = Sunday … 6 = Saturday */
export const weekday = (day: IsoDay): number => toDate(day).getUTCDay();

export const monthKey = (day: IsoDay): string => day.slice(0, 7);

export function endOfMonth(month: string): IsoDay {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return fromDate(new Date(Date.UTC(y, m, 0, 12)));
}

export const startOfMonth = (month: string): IsoDay => `${month}-01`;

export function daysBetween(from: IsoDay, to: IsoDay): IsoDay[] {
  const out: IsoDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const out: string[] = [];
  for (let m = fromMonth; m <= toMonth; m = monthKey(addMonths(`${m}-01`, 1))) out.push(m);
  return out;
}

/** Moves weekend dates forward to Monday (banks don't settle on weekends). */
export function nextBusinessDay(day: IsoDay): IsoDay {
  let d = day;
  while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
  return d;
}

export const quarterOf = (day: IsoDay): string => {
  const m = Number(day.slice(5, 7));
  return `${day.slice(0, 4)}-Q${Math.ceil(m / 3)}`;
};
