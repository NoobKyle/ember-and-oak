const TZ = 'America/Chicago';

/** Formats integer cents as currency (all money is stored in cents). */
export function formatCurrency(cents: number, options: { decimals?: boolean; currency?: string } = {}): string {
  const { decimals = true, currency = 'USD' } = options;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(cents / 100);
}

/** Whole-dollar currency, for KPIs and tables where cents are noise. */
export const formatMoney = (cents: number): string => formatCurrency(cents, { decimals: false });

/** Compact currency for chart axes and tight spaces: $54.9k, $1.2M. */
export function formatCompactCurrency(cents: number): string {
  const dollars = cents / 100;
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}$${abs.toFixed(0)}`;
}

/** Percentage from a ratio: 0.284 → "28.4%". */
export function formatPercent(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

export interface Delta {
  /** Relative change, e.g. 0.06 for +6%. Null when there is no meaningful base. */
  ratio: number | null;
  direction: 'up' | 'down' | 'flat';
  /** Whether the change is good news, given which direction is favorable. */
  tone: 'good' | 'bad' | 'neutral';
  label: string;
}

/**
 * Change versus a prior value. `favorable` says which direction is good
 * (revenue up is good; expenses up is bad).
 */
export function computeDelta(value: number, prior: number | null, favorable: 'up' | 'down' | 'none' = 'up'): Delta | null {
  if (prior === null) return null;
  const diff = value - prior;
  const direction = Math.abs(diff) < 1 ? 'flat' : diff > 0 ? 'up' : 'down';
  const ratio = prior === 0 ? null : diff / Math.abs(prior);
  const tone =
    direction === 'flat' || favorable === 'none' ? 'neutral' : (direction === favorable) ? 'good' : 'bad';
  const label =
    ratio === null ? `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${formatMoney(Math.abs(diff))}`
    : direction === 'flat' ? '0.0%'
    : `${diff > 0 ? '+' : '−'}${formatPercent(Math.abs(ratio))}`;
  return { ratio, direction, tone, label };
}

/** Formats a duration in seconds as e.g. "2d 3h 4m" or "45s". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3_600);
  const m = Math.floor((s % 3_600) / 60);
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function formatDateTime(iso: string, timeZone = TZ): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso));
}

/** A calendar day ("2026-11-27") without timezone drift: "Nov 27, 2026". */
export function formatDay(day: string, style: 'medium' | 'short' | 'long' = 'medium'): string {
  const d = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  const options: Intl.DateTimeFormatOptions =
    style === 'short' ? { month: 'short', day: 'numeric' }
    : style === 'long' ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(d);
}

/** "2026-10" → "Oct". */
export const formatMonthShort = (month: string): string => formatDay(`${month}-15`, 'short').split(' ')[0]!;

/** "2026-01" → "2025-12". */
export function priorMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Today's date in the cafe's timezone, e.g. "Saturday, November 28, 2026". */
export function formatToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: TZ }).format(now);
}

/** "in 5 days", "today", "3 days overdue". */
export function formatDueIn(days: number | null): string {
  if (days === null) return '';
  if (days === 0) return 'Due today';
  if (days < 0) return `${-days} day${days === -1 ? '' : 's'} overdue`;
  return `Due in ${days} day${days === 1 ? '' : 's'}`;
}

export function formatAddress(parts: {
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
}): string {
  const street = [parts.addressLine1, parts.addressLine2].filter(Boolean).join(', ');
  return `${street}, ${parts.city}, ${parts.state} ${parts.postalCode}`;
}

export const humanize = (s: string): string => s.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const initials = (first: string, last: string): string => `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
