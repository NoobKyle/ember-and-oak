import { describe, expect, it } from 'vitest';
import { findMatchIssues, normalizeInvoiceNumber, priceWithinTolerance, type MatchInput } from '../../src/services/procurement/matching';

const poLine = { id: 'L1', description: 'Oat milk', unit: 'carton', quantity: 20, unitPriceCents: 3_85, receivedQty: 20, invoicedQty: 0 };
const base = (over: Partial<MatchInput> = {}): MatchInput => ({
  billNumber: 'LSD-1', amountCents: 20 * 3_85, issueDate: '2026-11-25', purchaseOrderId: 'PO1', requiresPo: true,
  poLines: [poLine],
  lines: [{ poLineId: 'L1', description: 'Oat milk', quantity: 20, unitPriceCents: 3_85, amountCents: 20 * 3_85 }],
  others: [],
  ...over,
});
const types = (input: MatchInput) => findMatchIssues(input).map((i) => i.type);

describe('three-way match', () => {
  it('passes when the invoice equals the PO and what was received', () => {
    expect(findMatchIssues(base())).toEqual([]);
  });

  it('allows small price differences (1% or 5¢) but flags anything larger', () => {
    expect(priceWithinTolerance(3_85, 3_90)).toBe(true); // 5¢
    expect(priceWithinTolerance(3_85, 3_91)).toBe(false);
    expect(priceWithinTolerance(62_50, 63_12)).toBe(true); // 62¢ < 1% of $62.50
    expect(priceWithinTolerance(62_50, 63_14)).toBe(false);
    const [issue] = findMatchIssues(base({ lines: [{ poLineId: 'L1', description: 'Oat milk', quantity: 20, unitPriceCents: 4_10, amountCents: 82_00 }] }));
    expect(issue).toMatchObject({ type: 'PRICE', expected: '$3.85', actual: '$4.10', varianceCents: 5_00 });
  });

  it('flags quantities billed beyond what was received', () => {
    const short = base({ poLines: [{ ...poLine, receivedQty: 15 }] });
    const [issue] = findMatchIssues(short);
    expect(issue).toMatchObject({ type: 'QUANTITY', expected: '15', actual: '20', varianceCents: 5 * 3_85 });
    expect(issue!.message).toMatch(/only 15 cartons received/);
    const nothing = findMatchIssues(base({ poLines: [{ ...poLine, receivedQty: 0 }] }));
    expect(nothing[0]!.message).toMatch(/nothing has been received/);
  });

  it('supports partial invoicing: a second invoice may bill only the remainder', () => {
    const second = base({ poLines: [{ ...poLine, invoicedQty: 12 }], lines: [{ poLineId: 'L1', description: 'Oat milk', quantity: 8, unitPriceCents: 3_85, amountCents: 30_80 }] });
    expect(findMatchIssues(second)).toEqual([]);
    expect(types({ ...second, lines: [{ ...second.lines[0]!, quantity: 9, amountCents: 34_65 }] })).toEqual(['QUANTITY']);
  });

  it('flags charges that are not on the PO', () => {
    const extra = base({ lines: [...base().lines, { poLineId: null, description: 'Fuel surcharge', quantity: 1, unitPriceCents: 18_00, amountCents: 18_00 }] });
    expect(findMatchIssues(extra)).toEqual([expect.objectContaining({ type: 'PRICE', varianceCents: 18_00, expected: 'Not on PO' })]);
  });

  it('catches duplicates by invoice number (ignoring punctuation) or by amount and date', () => {
    expect(normalizeInvoiceNumber('ocb-2611 / 01077')).toBe('OCB261101077');
    const byNumber = findMatchIssues(base({ others: [{ id: 'B0', billNumber: 'lsd 1', amountCents: 99, issueDate: '2026-10-01', purchaseOrderId: null }] }));
    expect(byNumber.map((i) => i.type)).toEqual(['DUPLICATE']);
    const sameAmount = base({ purchaseOrderId: null, requiresPo: false, poLines: [], lines: [], others: [{ id: 'B0', billNumber: 'X-9', amountCents: 77_00, issueDate: '2026-11-23', purchaseOrderId: null }] });
    expect(types(sameAmount)).toEqual(['DUPLICATE']);
    expect(types({ ...sameAmount, issueDate: '2026-11-30' })).toEqual([]); // a week apart is a new delivery
  });

  it('requires a PO from PO vendors only', () => {
    expect(types(base({ purchaseOrderId: null, poLines: [], lines: [] }))).toEqual(['MISSING_PO']);
    expect(types(base({ purchaseOrderId: null, requiresPo: false, poLines: [], lines: [] }))).toEqual([]);
  });
});
