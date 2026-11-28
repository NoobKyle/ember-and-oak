import { describe, expect, it } from 'vitest';
import { formatAddress, formatCurrency, formatDuration } from './format';

describe('format utilities', () => {
  it('formats cents as USD', () => {
    expect(formatCurrency(1_850)).toBe('$18.50');
    expect(formatCurrency(5_800_000)).toBe('$58,000.00');
  });

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2m 5s');
    expect(formatDuration(3_720)).toBe('1h 2m');
    expect(formatDuration(90_061)).toBe('1d 1h 1m');
  });

  it('formats an address, skipping empty lines', () => {
    const base = { addressLine1: '418 W Davis St', city: 'Dallas', state: 'TX', postalCode: '75208' };
    expect(formatAddress(base)).toBe('418 W Davis St, Dallas, TX 75208');
    expect(formatAddress({ ...base, addressLine2: 'Suite 100' })).toBe(
      '418 W Davis St, Suite 100, Dallas, TX 75208',
    );
  });
});
