import { clockToMinutes, minutesToClock } from '@ember/shared';
import { describe, expect, it } from 'vitest';
import { formatClock, formatMinutes, shiftWeek, weekOf } from './common';

describe('HR time helpers', () => {
  it('formats durations and clock times', () => {
    expect(formatMinutes(450)).toBe('7h 30m');
    expect(formatMinutes(480)).toBe('8h');
    expect(formatClock(390)).toBe('6:30 AM');
    expect(formatClock(720)).toBe('12:00 PM');
    expect(formatClock(1050)).toBe('5:30 PM');
  });

  it('round-trips clock text and minutes', () => {
    expect(clockToMinutes('06:30')).toBe(390);
    expect(minutesToClock(1050)).toBe('17:30');
    expect(clockToMinutes('25:00')).toBeNull();
    expect(clockToMinutes('6:5')).toBeNull();
  });

  it('finds and moves workweeks', () => {
    expect(weekOf('2026-11-29')).toBe('2026-11-23');
    expect(shiftWeek('2026-11-23', 1)).toBe('2026-11-30');
    expect(shiftWeek('2026-11-23', -2)).toBe('2026-11-09');
  });
});
