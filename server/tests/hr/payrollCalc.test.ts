import { describe, expect, it } from 'vitest';
import { calculatePay, hourlyGross, salaryGross, splitOvertime, workedMinutes, workweekStart } from '../../src/services/hr/payrollCalc';

describe('payroll math (educational estimates)', () => {
  it('finds the Monday that starts each workweek', () => {
    expect(workweekStart('2026-11-23')).toBe('2026-11-23'); // Monday
    expect(workweekStart('2026-11-29')).toBe('2026-11-23'); // Sunday belongs to the same week
    expect(workweekStart('2026-11-30')).toBe('2026-11-30');
  });

  it('pays overtime only for non-exempt hours over 40 in a single workweek', () => {
    // Week 1: 42.5 h, week 2: 35 h → 2.5 h OT, not (77.5 − 80) or a period-level average.
    const days = [
      ...['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28'].map((date) => ({ date, minutes: 510 })),
      ...['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date) => ({ date, minutes: 420 })),
    ];
    const split = splitOvertime(days, false);
    expect(split.overtimeMinutes).toBe(150);
    expect(split.regularMinutes).toBe(42.5 * 60 + 35 * 60 - 150);
    expect(splitOvertime(days, true).overtimeMinutes).toBe(0);
  });

  it('computes hourly gross with 1.5× overtime in integer cents', () => {
    expect(hourlyGross(18_00, 40 * 60, 30)).toBe(720_00 + 13_50); // 0.5 h at $27.00
    expect(hourlyGross(14_50, 25, 0)).toBe(604); // 25 min at $14.50 = $6.0417 → 604
  });

  it('prorates salary by days employed in the period', () => {
    expect(salaryGross(46_000_00, 14)).toBe(1_769_23); // 46,000 / 26 = 1,769.23
    expect(salaryGross(46_000_00, 7)).toBe(884_62);
  });

  it('separates employee deductions from employer expense', () => {
    const p = calculatePay({ grossCents: 1_000_00, withholdingBps: 500, ytdWagesCents: 0 });
    expect(p).toMatchObject({
      employeeFicaCents: 76_50, federalWithholdingCents: 50_00, employeeTaxesCents: 126_50, netCents: 873_50,
      employerFicaCents: 76_50, futaCents: 6_00, sutaCents: 27_00, employerTaxesCents: 109_50, employerCostCents: 1_109_50,
    });
    expect(p.netCents + p.employeeTaxesCents).toBe(p.grossCents);
  });

  it('stops FUTA and SUTA at their annual wage bases, including mid-paycheck', () => {
    // $6,800 already paid: only $200 of this $1,000 check is FUTA-taxable; all of it is still SUTA-taxable.
    const crossing = calculatePay({ grossCents: 1_000_00, withholdingBps: 0, ytdWagesCents: 6_800_00 });
    expect(crossing.futaCents).toBe(1_20);
    expect(crossing.sutaCents).toBe(27_00);
    const capped = calculatePay({ grossCents: 1_000_00, withholdingBps: 0, ytdWagesCents: 9_500_00 });
    expect(capped.futaCents).toBe(0);
    expect(capped.sutaCents).toBe(0);
    expect(capped.employerFicaCents).toBe(76_50); // FICA has no cap at these wages
  });

  it('measures timesheet minutes net of breaks', () => {
    expect(workedMinutes({ clockIn: 360, clockOut: 840, breakMinutes: 30 })).toBe(450);
  });
});
