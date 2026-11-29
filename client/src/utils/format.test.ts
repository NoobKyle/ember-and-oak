import { describe, expect, it } from 'vitest';
import {
  computeDelta,
  formatAddress,
  formatCompactCurrency,
  formatCurrency,
  formatDay,
  formatDueIn,
  formatDuration,
  formatMoney,
  formatPercent,
} from './format';

describe('currency', () => {
  it('formats cents as USD', () => {
    expect(formatCurrency(1_850)).toBe('$18.50');
    expect(formatMoney(5_800_049)).toBe('$58,000');
  });

  it('formats compact amounts for axes', () => {
    expect(formatCompactCurrency(5_486_447)).toBe('$54.9k');
    expect(formatCompactCurrency(100_000_00)).toBe('$100k');
    expect(formatCompactCurrency(-423_000)).toBe('-$4.2k');
    expect(formatCompactCurrency(150_000_000)).toBe('$1.5M');
    expect(formatCompactCurrency(42_00)).toBe('$42');
  });

  it('formats percents', () => {
    expect(formatPercent(0.2843)).toBe('28.4%');
  });
});

describe('computeDelta', () => {
  it('treats an increase as good when up is favorable', () => {
    expect(computeDelta(110, 100, 'up')).toMatchObject({ direction: 'up', tone: 'good', label: '+10.0%' });
  });

  it('treats an increase as bad when down is favorable', () => {
    expect(computeDelta(110, 100, 'down')).toMatchObject({ direction: 'up', tone: 'bad' });
  });

  it('handles a zero base and missing prior', () => {
    expect(computeDelta(5_000, 0)?.ratio).toBeNull();
    expect(computeDelta(5_000, 0)?.label).toBe('+$50');
    expect(computeDelta(5_000, null)).toBeNull();
  });

  it('uses the magnitude of a negative base', () => {
    // Operating income from -$1,000 to +$1,000 is an improvement of 200%.
    expect(computeDelta(100_000, -100_000, 'up')).toMatchObject({ tone: 'good', label: '+200.0%' });
  });
});

describe('dates', () => {
  it('formats calendar days without timezone drift', () => {
    expect(formatDay('2026-11-27')).toBe('Nov 27, 2026');
    expect(formatDay('2026-12-01', 'short')).toBe('Dec 1');
  });

  it('describes due dates', () => {
    expect(formatDueIn(-3)).toBe('3 days overdue');
    expect(formatDueIn(-1)).toBe('1 day overdue');
    expect(formatDueIn(0)).toBe('Due today');
    expect(formatDueIn(5)).toBe('Due in 5 days');
  });

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(90_061)).toBe('1d 1h 1m');
  });

  it('formats an address, skipping empty lines', () => {
    const base = { addressLine1: '418 W Davis St', city: 'Dallas', state: 'TX', postalCode: '75208' };
    expect(formatAddress({ ...base, addressLine2: 'Suite 100' })).toBe('418 W Davis St, Suite 100, Dallas, TX 75208');
  });
});
