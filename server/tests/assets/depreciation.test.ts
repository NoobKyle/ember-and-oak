import { describe, expect, it } from 'vitest';
import { addMonths, buildSchedule, monthDepreciation, straightLineThrough, type DepreciableAsset } from '../../src/services/assets/depreciationMath';

const espresso: DepreciableAsset = { costCents: 17_400_00, salvageCents: 1_500_00, usefulLifeMonths: 84, startMonth: '2025-06' };
const total = (rows: Array<{ amountCents: number }>) => rows.reduce((s, r) => s + r.amountCents, 0);

describe('straight-line depreciation', () => {
  it('charges (cost − salvage) ÷ life each month', () => {
    // $15,900 over 84 months = $189.2857… → $189.28 a month
    expect(monthDepreciation(espresso, '2025-06', { postedCents: 0, monthsPosted: 0 })).toBe(189_28);
  });

  it('nothing before the start month', () => {
    expect(monthDepreciation(espresso, '2025-05', { postedCents: 0, monthsPosted: 0 })).toBe(0);
  });

  it('depreciates exactly cost − salvage over the life, then stops', () => {
    const rows = buildSchedule(espresso, []);
    expect(rows).toHaveLength(84);
    expect(total(rows)).toBe(15_900_00);
    expect(rows.at(-1)!.bookValueCents).toBe(1_500_00); // book value lands on salvage
    expect(rows[0]!.month).toBe('2025-06');
    expect(rows.at(-1)!.month).toBe('2032-05');
    expect(monthDepreciation(espresso, '2032-06', { postedCents: 15_900_00, monthsPosted: 84 })).toBe(0);
  });

  it('puts rounding in the final month', () => {
    const odd: DepreciableAsset = { costCents: 1_000_00, salvageCents: 0, usefulLifeMonths: 3, startMonth: '2026-01' };
    expect(buildSchedule(odd, []).map((r) => r.amountCents)).toEqual([33_333, 33_333, 33_334]);
  });

  it('a no-salvage 36-month laptop', () => {
    const laptop: DepreciableAsset = { costCents: 1_350_00, salvageCents: 0, usefulLifeMonths: 36, startMonth: '2025-06' };
    const rows = straightLineThrough(laptop, '2026-10');
    expect(rows).toHaveLength(17);
    expect(total(rows)).toBe(17 * 37_50);
  });

  it('a longer useful life spreads the remaining book value over the remaining months (prospective)', () => {
    const posted = straightLineThrough(espresso, '2026-10'); // 17 months
    const acc = total(posted);
    const longer = { ...espresso, usefulLifeMonths: 120 };
    const next = monthDepreciation(longer, '2026-11', { postedCents: acc, monthsPosted: posted.length });
    expect(next).toBe(Math.floor((15_900_00 - acc) / (120 - 17)));
    const schedule = buildSchedule(longer, posted);
    expect(schedule.filter((r) => r.posted)).toHaveLength(17); // history untouched
    expect(schedule).toHaveLength(120);
    expect(total(schedule)).toBe(15_900_00);
  });

  it('a higher salvage value lowers the remaining charge', () => {
    const posted = straightLineThrough(espresso, '2026-10');
    const acc = total(posted);
    const next = monthDepreciation({ ...espresso, salvageCents: 3_000_00 }, '2026-11', { postedCents: acc, monthsPosted: 17 });
    expect(next).toBe(Math.floor((14_400_00 - acc) / 67));
    expect(total(buildSchedule({ ...espresso, salvageCents: 3_000_00 }, posted))).toBe(14_400_00);
  });

  it('a later start date delays the first charge', () => {
    const late = { ...espresso, startMonth: '2026-12' };
    expect(straightLineThrough(late, '2026-11')).toEqual([]);
    expect(buildSchedule(late, [])[0]!.month).toBe('2026-12');
  });

  it('retired assets stop depreciating', () => {
    expect(monthDepreciation({ ...espresso, active: false }, '2026-11', { postedCents: 0, monthsPosted: 0 })).toBe(0);
  });

  it('month arithmetic crosses years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});
