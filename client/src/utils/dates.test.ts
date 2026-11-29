import { describe, expect, it } from 'vitest';
import { addDays } from './dates';

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-11-27', 5)).toBe('2026-12-02');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
