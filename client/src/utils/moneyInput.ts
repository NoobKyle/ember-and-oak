import { centsToDecimalString, MoneyError, parseMoney } from '@ember/shared';

/**
 * Helpers for money text inputs. The user types dollars; the app stores cents.
 * Parsing is string-based (no floats) and reuses the shared money module.
 */

/** "1,234.5" → 123450; empty → 0; invalid → null. */
export function parseMoneyInput(text: string): number | null {
  if (text.trim() === '') return 0;
  try {
    return parseMoney(text);
  } catch (e) {
    if (e instanceof MoneyError) return null;
    throw e;
  }
}

/** Cents → editable text: 123450 → "1234.50", 0 → "" (so blank lines stay blank). */
export function formatMoneyInput(cents: number | null | undefined): string {
  if (!cents) return '';
  return centsToDecimalString(cents);
}

/** Quantity text in thousandths: "1.5" → 1500. */
export function parseQuantity(text: string): number | null {
  const match = /^\s*(\d+)(?:\.(\d{0,3}))?\s*$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
}

export function formatQuantity(milli: number): string {
  const whole = Math.trunc(milli / 1000);
  const frac = milli % 1000;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(3, '0').replace(/0+$/, '')}`;
}
