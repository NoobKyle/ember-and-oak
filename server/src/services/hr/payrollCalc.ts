import { applyRateBps } from '@ember/shared';

/**
 * Educational payroll math in integer cents. Simplified estimates for a
 * fictional company, not tax filing calculations.
 */

export const FICA_BPS = 765; // Social Security 6.2% + Medicare 1.45%, each side
export const FUTA_BPS = 60;
export const FUTA_WAGE_BASE_CENTS = 7_000_00;
export const TX_SUTA_BPS = 270; // new-employer rate
export const TX_SUTA_WAGE_BASE_CENTS = 9_000_00;
export const WEEKLY_OT_THRESHOLD_MINUTES = 40 * 60;

/** a / b rounded half-up, for non-negative integers. */
function divRound(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}

/** Monday of the workweek containing `day` (YYYY-MM-DD). */
export function workweekStart(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

export interface WorkedDay {
  date: string;
  minutes: number;
}

/** Splits worked time into regular and overtime minutes, week by week (Mon–Sun). */
export function splitOvertime(days: WorkedDay[], exempt: boolean) {
  const byWeek = new Map<string, number>();
  for (const d of days) byWeek.set(workweekStart(d.date), (byWeek.get(workweekStart(d.date)) ?? 0) + d.minutes);
  const weeks = [...byWeek].sort(([a], [b]) => a.localeCompare(b)).map(([weekStart, minutes]) => ({
    weekStart,
    minutes,
    overtimeMinutes: exempt ? 0 : Math.max(0, minutes - WEEKLY_OT_THRESHOLD_MINUTES),
  }));
  const overtimeMinutes = weeks.reduce((s, w) => s + w.overtimeMinutes, 0);
  const total = weeks.reduce((s, w) => s + w.minutes, 0);
  return { regularMinutes: total - overtimeMinutes, overtimeMinutes, weeks };
}

/** Hourly gross: regular time at the rate, overtime at 1.5×. */
export function hourlyGross(rateCents: number, regularMinutes: number, overtimeMinutes: number): number {
  return divRound(rateCents * regularMinutes * 2 + rateCents * overtimeMinutes * 3, 120);
}

/** Biweekly salary (annual ÷ 26), prorated for days employed in a 14-day period. */
export function salaryGross(annualCents: number, employedDays: number, periodDays = 14): number {
  return divRound(annualCents * Math.min(employedDays, periodDays), 26 * periodDays);
}

export interface PayCalculation {
  grossCents: number;
  employeeFicaCents: number;
  federalWithholdingCents: number;
  /** Employee deductions: what is withheld from gross pay. */
  employeeTaxesCents: number;
  netCents: number;
  employerFicaCents: number;
  futaCents: number;
  sutaCents: number;
  /** Employer expense on top of gross wages. */
  employerTaxesCents: number;
  employerCostCents: number;
}

/**
 * Withholding and employer-tax estimates for one paycheck. `ytdWagesCents`
 * is the employee's gross already paid this calendar year (for FUTA/SUTA caps).
 */
export function calculatePay(input: { grossCents: number; withholdingBps: number; ytdWagesCents: number }): PayCalculation {
  const { grossCents: gross, withholdingBps, ytdWagesCents: ytd } = input;
  const taxable = (base: number) => Math.max(0, Math.min(gross, base - ytd));
  const employeeFica = applyRateBps(gross, FICA_BPS);
  const fit = applyRateBps(gross, withholdingBps);
  const employerFica = applyRateBps(gross, FICA_BPS);
  const futa = applyRateBps(taxable(FUTA_WAGE_BASE_CENTS), FUTA_BPS);
  const suta = applyRateBps(taxable(TX_SUTA_WAGE_BASE_CENTS), TX_SUTA_BPS);
  return {
    grossCents: gross,
    employeeFicaCents: employeeFica,
    federalWithholdingCents: fit,
    employeeTaxesCents: employeeFica + fit,
    netCents: gross - employeeFica - fit,
    employerFicaCents: employerFica,
    futaCents: futa,
    sutaCents: suta,
    employerTaxesCents: employerFica + futa + suta,
    employerCostCents: gross + employerFica + futa + suta,
  };
}

/** Minutes worked on a timesheet line. */
export const workedMinutes = (e: { clockIn: number; clockOut: number; breakMinutes: number }) =>
  Math.max(0, e.clockOut - e.clockIn - e.breakMinutes);
