import { describe, expect, it } from 'vitest';
import { linesValid } from './LineItemsEditor';
import { categoryLabel, termsLabel } from './common';

describe('procurement helpers', () => {
  it('labels payment terms and categories', () => {
    expect(termsLabel('NET_15')).toBe('Net 15');
    expect(termsLabel('DUE_ON_RECEIPT')).toBe('Due on receipt');
    expect(categoryLabel('BEVERAGE_SUPPLIES')).toBe('Beverage supplies');
  });

  it('requires a description, whole quantity and positive price on every line', () => {
    const ok = { itemId: null, description: 'Oat milk', unit: 'carton', quantity: 12, unitPriceCents: 385 };
    expect(linesValid([ok])).toBe(true);
    expect(linesValid([])).toBe(false);
    expect(linesValid([{ ...ok, unitPriceCents: 0 }])).toBe(false);
    expect(linesValid([{ ...ok, quantity: 0 }])).toBe(false);
    expect(linesValid([{ ...ok, description: 'x' }])).toBe(false);
  });
});
