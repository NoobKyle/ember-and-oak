import { describe, expect, it } from 'vitest';
import {
  adjustValue, allocate, averageCost, checkUsage, EMPTY, expiredLayers, gainValue, issue, issueCost, receive, remainingLayers, replay,
  stockStatus, StockError, suggestedPacks,
} from '../../src/services/inventory/costing';

describe('weighted-average costing', () => {
  it('blends deliveries at different prices into one average', () => {
    let s = receive(EMPTY, 10, 62_50 * 2); // 10 lb at $12.50/lb
    s = receive(s, 10, 65_00 * 2); // 10 lb at $13.00/lb
    expect(s).toEqual({ qty: 20, valueCents: 255_00 });
    expect(averageCost(s)).toBe(12_75);
  });

  it('issues at the average and keeps exact cents on the shelf', () => {
    const s = receive(EMPTY, 3, 100); // 33.33…¢ each
    const first = issue(s, 1);
    expect(first.costCents).toBe(33);
    expect(first.state).toEqual({ qty: 2, valueCents: 67 });
    const second = issue(first.state, 1);
    expect(second.costCents).toBe(34); // 67 / 2 = 33.5 → rounds to 34
    const last = issue(second.state, 1);
    expect(last.costCents).toBe(33); // the last unit takes whatever is left
    expect(last.state).toEqual(EMPTY);
  });

  it('issuing everything on hand relieves the full value', () => {
    expect(issueCost({ qty: 7, valueCents: 10_01 }, 7)).toBe(10_01);
  });

  it('refuses to issue more than is on hand', () => {
    expect(() => issueCost({ qty: 2, valueCents: 500 }, 3)).toThrow(StockError);
    expect(() => replay([{ qtyDelta: 2, valueDeltaCents: 200 }, { qtyDelta: -3, valueDeltaCents: -300 }])).toThrow(StockError);
  });

  it('a value-only adjustment (invoice price variance) shifts the average', () => {
    const s = adjustValue(receive(EMPTY, 18, 18 * 3_85), 18 * 25); // billed $4.10 vs PO $3.85
    expect(averageCost(s)).toBeCloseTo(4_10, 5);
  });

  it('count gains are priced at the current average, or the catalog cost on an empty shelf', () => {
    expect(gainValue({ qty: 4, valueCents: 1_000 }, 2, 999)).toBe(500);
    expect(gainValue(EMPTY, 2, 395)).toBe(790);
  });

  it('a sequence of receipts and issues replays to the same totals', () => {
    let s = EMPTY;
    const moves: Array<{ qtyDelta: number; valueDeltaCents: number }> = [];
    for (const [q, v] of [[50, 24_25], [30, 15_00]] as const) { s = receive(s, q, v); moves.push({ qtyDelta: q, valueDeltaCents: v }); }
    for (const q of [12, 40, 28]) { const r = issue(s, q); s = r.state; moves.push({ qtyDelta: -q, valueDeltaCents: -r.costCents }); }
    expect(s).toEqual(EMPTY);
    expect(replay(moves)).toEqual(EMPTY);
  });

  it('allocates a charge across lines so the parts add up exactly', () => {
    expect(allocate(18_00, [116_40, 69_30, 38_40])).toEqual([935, 557, 308]);
    expect(allocate(18_00, [116_40, 69_30, 38_40]).reduce((s, x) => s + x, 0)).toBe(18_00);
    expect(allocate(-10, [1, 1, 1])).toEqual([-4, -3, -3]);
    expect(allocate(5, [0, 0])).toEqual([3, 2]);
  });
});

describe('expiry layers (oldest used first)', () => {
  const moves = [
    { date: '2026-11-02', qtyDelta: 20, expiresOn: '2026-11-16' },
    { date: '2026-11-09', qtyDelta: 20, expiresOn: '2026-11-23' },
    { date: '2026-11-15', qtyDelta: -25 },
    { date: '2026-11-16', qtyDelta: 20, expiresOn: '2026-11-30' },
  ];
  it('consumes the oldest layer first', () => {
    expect(remainingLayers(moves)).toEqual([
      { qty: 15, receivedOn: '2026-11-09', expiresOn: '2026-11-23' },
      { qty: 20, receivedOn: '2026-11-16', expiresOn: '2026-11-30' },
    ]);
  });
  it('flags layers past their date', () => {
    expect(expiredLayers(remainingLayers(moves), '2026-11-27').map((l) => l.qty)).toEqual([15]);
    expect(expiredLayers(remainingLayers(moves), '2026-11-23')).toEqual([]);
  });
});

describe('alert rules', () => {
  it('flags usage more than 1.5× (or under 0.5×) the weekly average when it is worth $25', () => {
    const prior = [1000, 1000, 1000, 1000];
    expect(checkUsage(1600, prior, 9.2).flagged).toBe(true); // +600 cups × 9.2¢ = $55
    expect(checkUsage(1400, prior, 9.2).flagged).toBe(false); // only 1.4×
    expect(checkUsage(1600, prior, 2).flagged).toBe(false); // 1.6× but only $12
    expect(checkUsage(400, prior, 9.2).flagged).toBe(true); // 0.4×
    expect(checkUsage(1600, [1000, 1000], 9.2).flagged).toBe(false); // not enough history
  });

  it('suggests whole packs to bring stock back to par', () => {
    expect(suggestedPacks({ parLevel: 4000, packSize: 1000 }, 242, 0)).toBe(4);
    expect(suggestedPacks({ parLevel: 40, packSize: 1 }, 12, 0)).toBe(28);
    expect(suggestedPacks({ parLevel: 100, packSize: 5 }, 120, 0)).toBe(1); // never zero when reordering
  });

  it('classifies stock levels', () => {
    expect(stockStatus({ reorderPoint: 10 }, 0, 5)).toBe('OUT');
    expect(stockStatus({ reorderPoint: 10 }, 8, 0)).toBe('REORDER');
    expect(stockStatus({ reorderPoint: 10 }, 8, 20)).toBe('LOW');
    expect(stockStatus({ reorderPoint: 10 }, 11, 0)).toBe('OK');
  });
});
