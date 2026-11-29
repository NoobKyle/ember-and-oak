import { describe, expect, it } from 'vitest';
import { buildUrl } from '@/services/apiClient';
import { formatMoneyInput, formatQuantity, parseMoneyInput, parseQuantity } from './moneyInput';

describe('money input', () => {
  it('parses typed dollars into exact cents', () => {
    expect(parseMoneyInput('1,234.5')).toBe(123_450);
    expect(parseMoneyInput('19.99')).toBe(1_999);
    expect(parseMoneyInput('')).toBe(0);
    expect(parseMoneyInput('12.345')).toBeNull();
    expect(parseMoneyInput('abc')).toBeNull();
  });

  it('round-trips through the editable format', () => {
    expect(formatMoneyInput(123_450)).toBe('1234.50');
    expect(parseMoneyInput(formatMoneyInput(1_999))).toBe(1_999);
    expect(formatMoneyInput(0)).toBe('');
  });

  it('parses quantities in thousandths', () => {
    expect(parseQuantity('1.5')).toBe(1_500);
    expect(parseQuantity('3')).toBe(3_000);
    expect(parseQuantity('0.125')).toBe(125);
    expect(parseQuantity('1.2345')).toBeNull();
    expect(formatQuantity(1_500)).toBe('1.5');
    expect(formatQuantity(3_000)).toBe('3');
  });
});

describe('report export URLs', () => {
  it('builds CSV download links with the date range', () => {
    expect(buildUrl('/finance/reports/trial-balance', { asOf: '2026-10-31', format: 'csv' })).toBe(
      '/api/finance/reports/trial-balance?asOf=2026-10-31&format=csv',
    );
  });
});
