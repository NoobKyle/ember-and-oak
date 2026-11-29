import { describe, expect, it } from 'vitest';
import {
  allocateCents,
  applyRateBps,
  centsToDecimalString,
  formatCents,
  MoneyError,
  multiplyQuantity,
  parseMoney,
  sumCents,
} from '@ember/shared';

describe('decimal-safe money', () => {
  it('parses user input exactly, without floats', () => {
    expect(parseMoney('1,234.56')).toBe(123_456);
    expect(parseMoney('$12')).toBe(1_200);
    expect(parseMoney('0.1')).toBe(10);
    expect(parseMoney('-0.50')).toBe(-50);
    expect(parseMoney('(25.00)')).toBe(-2_500);
    expect(parseMoney('19.99')).toBe(1_999); // 19.99 * 100 in floats is 1998.9999…
  });

  it('rejects ambiguous or over-precise input', () => {
    expect(() => parseMoney('1.005')).toThrow(MoneyError);
    expect(() => parseMoney('abc')).toThrow(MoneyError);
    expect(() => parseMoney('')).toThrow(MoneyError);
    expect(() => parseMoney('.')).toThrow(MoneyError);
  });

  it('sums exactly where floating point would drift', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(sumCents([parseMoney('0.1'), parseMoney('0.2')])).toBe(parseMoney('0.3'));
    expect(sumCents(Array.from({ length: 1_000 }, () => 1))).toBe(1_000);
    expect(() => sumCents([1.5])).toThrow(MoneyError);
  });

  it('applies rates with integer round-half-up', () => {
    expect(applyRateBps(10_000, 825)).toBe(825); // 8.25% of $100.00
    expect(applyRateBps(1_999, 825)).toBe(165); // 164.9175 → 165
    expect(applyRateBps(606, 825)).toBe(50); // 49.995 → 50 (half-up)
    expect(applyRateBps(-606, 825)).toBe(-50);
    expect(multiplyQuantity(300, 1_500)).toBe(450); // 1.5 × $3.00
    expect(multiplyQuantity(333, 333)).toBe(111); // 0.333 × $3.33 = 1.10889 → 111
  });

  it('allocates totals so the parts always add back exactly', () => {
    expect(allocateCents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateCents(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    const parts = allocateCents(123_457, [17_400_00, 2_300_00, 2_300_00]);
    expect(parts.reduce((s, p) => s + p, 0)).toBe(123_457);
    expect(allocateCents(10, [0, 0])).toEqual([10, 0]);
  });

  it('formats cents for display and export', () => {
    expect(formatCents(123_456)).toBe('$1,234.56');
    expect(formatCents(-5)).toBe('-$0.05');
    expect(formatCents(149, { decimals: false })).toBe('$1');
    expect(centsToDecimalString(-123_405)).toBe('-1234.05');
  });
});
