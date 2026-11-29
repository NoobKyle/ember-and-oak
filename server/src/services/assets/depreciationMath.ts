/**
 * Pure straight-line depreciation with prospective changes in estimate.
 * Each month depreciates (remaining depreciable cost) ÷ (remaining months), rounded down;
 * the final month takes whatever is left, so the total is exactly cost − salvage.
 */

export interface DepreciableAsset {
  costCents: number;
  salvageCents: number;
  usefulLifeMonths: number;
  /** First month depreciated, YYYY-MM (full-month convention). */
  startMonth: string;
  /** Disposed or retired assets stop depreciating. */
  active?: boolean;
}

export interface Posted {
  postedCents: number;
  monthsPosted: number;
}

export const depreciableBase = (a: DepreciableAsset) => Math.max(0, a.costCents - a.salvageCents);

export function monthIndex(from: string, to: string) {
  const [y1, m1] = from.split('-').map(Number) as [number, number];
  const [y2, m2] = to.split('-').map(Number) as [number, number];
  return (y2 - y1) * 12 + (m2 - m1);
}

export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Depreciation for one month given what has already been posted. */
export function monthDepreciation(a: DepreciableAsset, month: string, posted: Posted): number {
  if (a.active === false) return 0;
  if (month < a.startMonth) return 0;
  const remaining = depreciableBase(a) - posted.postedCents;
  if (remaining <= 0) return 0;
  const monthsLeft = a.usefulLifeMonths - posted.monthsPosted;
  if (monthsLeft <= 1) return remaining;
  return Math.floor(remaining / monthsLeft);
}

export interface ScheduleRow {
  month: string;
  amountCents: number;
  accumulatedCents: number;
  bookValueCents: number;
  posted: boolean;
}

/**
 * Full schedule: posted months as recorded, then projected months from the current estimate
 * until the asset is fully depreciated.
 */
export function buildSchedule(a: DepreciableAsset, postedRows: Array<{ month: string; amountCents: number }>, horizon = 600): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  let acc = 0;
  const sorted = [...postedRows].sort((x, y) => x.month.localeCompare(y.month));
  for (const p of sorted) {
    acc += p.amountCents;
    rows.push({ month: p.month, amountCents: p.amountCents, accumulatedCents: acc, bookValueCents: a.costCents - acc, posted: true });
  }
  if (a.active === false) return rows;
  let month = sorted.length ? addMonths(sorted[sorted.length - 1]!.month, 1) : a.startMonth;
  if (month < a.startMonth) month = a.startMonth;
  let n = sorted.length;
  for (let i = 0; i < horizon; i++) {
    const amount = monthDepreciation(a, month, { postedCents: acc, monthsPosted: n });
    if (amount <= 0) break;
    acc += amount;
    n += 1;
    rows.push({ month, amountCents: amount, accumulatedCents: acc, bookValueCents: a.costCents - acc, posted: false });
    month = addMonths(month, 1);
  }
  return rows;
}

/** Straight-line amounts from scratch through `throughMonth` (no posting history), for seeds and previews. */
export function straightLineThrough(a: DepreciableAsset, throughMonth: string): Array<{ month: string; amountCents: number }> {
  const out: Array<{ month: string; amountCents: number }> = [];
  let acc = 0;
  for (let month = a.startMonth, n = 0; month <= throughMonth; month = addMonths(month, 1), n++) {
    const amount = monthDepreciation(a, month, { postedCents: acc, monthsPosted: n });
    if (amount <= 0) break;
    acc += amount;
    out.push({ month, amountCents: amount });
  }
  return out;
}
