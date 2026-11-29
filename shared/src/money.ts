/**
 * Decimal-safe money helpers. All amounts are integer cents; nothing here
 * performs floating-point arithmetic on money.
 */

export type Cents = number;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertCents(value: number, label = 'amount'): asserts value is Cents {
  if (!Number.isSafeInteger(value)) throw new MoneyError(`${label} must be a whole number of cents`);
}

/**
 * Parses a user-entered amount into cents without floats:
 * "1,234.56" → 123456, "$12" → 1200, "-0.5" → -50, "(25.00)" → -2500.
 * More than two decimal places is rejected rather than silently rounded.
 */
export function parseMoney(input: string): Cents {
  let s = input.trim().replace(/[$,\s]/g, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!match || (match[1] === '' && (match[2] ?? '') === '')) throw new MoneyError(`"${input}" is not a valid amount`);
  const whole = match[1] === '' ? 0 : Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + fraction;
  assertCents(cents);
  return negative && cents !== 0 ? -cents : cents;
}

/** Integer cents → "1234.56" (no grouping, for inputs and CSV). */
export function centsToDecimalString(cents: Cents): string {
  assertCents(cents);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** "$1,234.56" with grouping. */
export function formatCents(cents: Cents, options: { decimals?: boolean } = {}): string {
  assertCents(cents);
  const { decimals = true } = options;
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.trunc(abs / 100).toLocaleString('en-US');
  if (!decimals) {
    const rounded = Math.trunc((abs + 50) / 100).toLocaleString('en-US');
    return `${sign}$${rounded}`;
  }
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    assertCents(v);
    total += v;
  }
  assertCents(total, 'total');
  return total;
}

/**
 * Applies a rate in basis points (825 = 8.25%) with integer round-half-up
 * away from zero. Used for sales tax and percentage budgets.
 */
export function applyRateBps(cents: Cents, bps: number): Cents {
  assertCents(cents);
  if (!Number.isInteger(bps)) throw new MoneyError('rate must be whole basis points');
  const product = cents * bps;
  assertCents(product, 'intermediate product');
  const sign = product < 0 ? -1 : 1;
  return sign * Math.trunc((Math.abs(product) + 5_000) / 10_000);
}

/** quantity (in thousandths) × unit price, rounded half-up: 1.5 × $3.00 → qtyMilli 1500. */
export function multiplyQuantity(unitCents: Cents, quantityMilli: number): Cents {
  assertCents(unitCents);
  if (!Number.isInteger(quantityMilli)) throw new MoneyError('quantity must be in whole thousandths');
  const product = unitCents * quantityMilli;
  assertCents(product, 'intermediate product');
  const sign = product < 0 ? -1 : 1;
  return sign * Math.trunc((Math.abs(product) + 500) / 1000);
}

/**
 * Splits `total` across integer `weights` so the parts always sum exactly to
 * the total (largest-remainder method). Weights may be cents or any integers.
 */
export function allocateCents(total: Cents, weights: readonly number[]): Cents[] {
  assertCents(total);
  if (weights.length === 0) return [];
  const weightSum = weights.reduce((s, w) => s + Math.abs(w), 0);
  if (weightSum === 0) {
    const parts = weights.map(() => 0);
    parts[0] = total;
    return parts;
  }
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => {
    const product = abs * Math.abs(w);
    return { floor: Math.trunc(product / weightSum), remainder: product % weightSum };
  });
  let leftover = abs - raw.reduce((s, r) => s + r.floor, 0);
  const order = raw.map((r, i) => ({ i, remainder: r.remainder })).sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  const parts = raw.map((r) => r.floor);
  for (const { i } of order) {
    if (leftover <= 0) break;
    parts[i]! += 1;
    leftover -= 1;
  }
  return parts.map((p) => p * sign);
}

/** Ratio for display only (variance %, margins). Never stored or used to derive money. */
export function displayRatio(numerator: Cents, denominator: Cents): number | null {
  return denominator === 0 ? null : numerator / denominator;
}
