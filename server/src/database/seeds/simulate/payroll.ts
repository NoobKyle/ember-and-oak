import {
  AS_OF,
  FICA_RATE,
  FUTA_RATE,
  FUTA_WAGE_BASE_CENTS,
  SOFT_OPEN,
  SPECIAL_DAYS,
  TX_SUTA_RATE,
  TX_SUTA_WAGE_BASE_CENTS,
} from '../constants';
import { addDays, daysBetween, endOfMonth, monthKey, nextBusinessDay, quarterOf, weekday, type IsoDay } from '../dates';
import { employeeSeeds, rateOn, type EmployeeSeed } from '../employees';
import type { Random } from '../random';
import type { LedgerBuilder } from './ledger';

export const FIRST_PAY_PERIOD_START: IsoDay = '2025-05-12';

export interface PayrollItemRecord {
  employeeNumber: string;
  hoursWorked: number;
  regularMinutes: number;
  overtimeMinutes: number;
  rateCents: number;
  grossCents: number;
  employeeFicaCents: number;
  federalWithholdingCents: number;
  netCents: number;
  employerFicaCents: number;
  futaCents: number;
  sutaCents: number;
}

export interface PayrollRunRecord {
  periodStart: IsoDay;
  periodEnd: IsoDay;
  payDate: IsoDay;
  status: 'APPROVED' | 'PAID';
  grossCents: number;
  employeeTaxesCents: number;
  netCents: number;
  employerTaxesCents: number;
  entryId: string;
  paymentEntryId: string | null;
  items: PayrollItemRecord[];
}

/** Share of normal hours worked on a given day (closed days, pre-opening training). */
function dayWorkFactor(emp: EmployeeSeed, day: IsoDay): number {
  if (day < emp.hireDate) return 0;
  if (SPECIAL_DAYS[day] === 0) return 0;
  // Weekend-only staff work Saturday and Sunday.
  if (emp.weeklyHours <= 16) return weekday(day) === 0 || weekday(day) === 6 ? 0.5 : 0;
  const base = 1 / 7;
  return day < SOFT_OPEN ? base * 0.6 : base; // training schedule before opening
}

const round = Math.round;

export function simulatePayroll(ledger: LedgerBuilder, rng: Random): PayrollRunRecord[] {
  const runs: PayrollRunRecord[] = [];
  const ytdWages = new Map<string, number>(); // `${year}:${employee}` → wages

  for (let start = FIRST_PAY_PERIOD_START; addDays(start, 13) <= AS_OF; start = addDays(start, 14)) {
    const end = addDays(start, 13);
    const payDate = addDays(end, 5); // Friday after period close
    const year = payDate.slice(0, 4);
    const items: PayrollItemRecord[] = [];

    for (const emp of employeeSeeds) {
      if (emp.payType === 'OWNER_DRAW' || emp.hireDate > end) continue;
      const rate = rateOn(emp, end);
      const days = daysBetween(start, end);
      let hours: number;
      let gross: number;

      if (emp.payType === 'SALARY') {
        const employedDays = days.filter((d) => d >= emp.hireDate).length;
        hours = round((emp.weeklyHours * 2 * employedDays) / 14);
        gross = round(((rate / 26) * employedDays) / 14);
      } else {
        const factor = days.reduce((sum, d) => sum + dayWorkFactor(emp, d), 0);
        hours = Math.round(rng.jitter(emp.weeklyHours * factor, 0.1) * 4) / 4; // quarter-hour precision
        gross = round(hours * rate);
      }
      if (gross === 0) continue;

      const key = `${year}:${emp.employeeNumber}`;
      const prior = ytdWages.get(key) ?? 0;
      ytdWages.set(key, prior + gross);
      const taxable = (base: number) => Math.max(0, Math.min(gross, base - prior));

      const employeeFica = round(gross * FICA_RATE);
      const fit = round(gross * emp.withholdingRate);
      items.push({
        employeeNumber: emp.employeeNumber,
        hoursWorked: hours,
        regularMinutes: Math.round(hours * 60),
        overtimeMinutes: 0,
        rateCents: emp.payType === 'SALARY' ? round(rate / 26) : rate,
        grossCents: gross,
        employeeFicaCents: employeeFica,
        federalWithholdingCents: fit,
        netCents: gross - employeeFica - fit,
        employerFicaCents: round(gross * FICA_RATE),
        futaCents: round(taxable(FUTA_WAGE_BASE_CENTS) * FUTA_RATE),
        sutaCents: round(taxable(TX_SUTA_WAGE_BASE_CENTS) * TX_SUTA_RATE),
      });
    }

    const sum = (f: (i: PayrollItemRecord) => number) => items.reduce((s, i) => s + f(i), 0);
    const gross = sum((i) => i.grossCents);
    const net = sum((i) => i.netCents);
    const federal = sum((i) => i.employeeFicaCents + i.federalWithholdingCents + i.employerFicaCents);
    const unemployment = sum((i) => i.futaCents + i.sutaCents);
    const employerTaxes = sum((i) => i.employerFicaCents + i.futaCents + i.sutaCents);

    // Accrual: recognize wages and employer taxes when the period closes.
    const entryId = ledger.post({
      date: end, source: 'PAYROLL', reference: `PR-${start}`,
      memo: `Payroll accrual ${start} – ${end}`,
      lines: [
        ...items.map((i) => ({ account: '6000' as const, debit: i.grossCents, employee: i.employeeNumber })),
        { account: '6010', debit: employerTaxes, memo: 'Employer FICA, FUTA, SUTA' },
        { account: '2200', credit: net },
        { account: '2210', credit: federal },
        { account: '2220', credit: unemployment },
      ],
    });

    const paid = payDate <= AS_OF;
    let paymentEntryId: string | null = null;
    if (paid) {
      paymentEntryId = ledger.post({
        date: payDate, source: 'PAYROLL', reference: `PR-${start}`,
        memo: `Payroll direct deposit – period ending ${end}`,
        lines: [
          { account: '2200', debit: net },
          { account: '1000', credit: net },
        ],
      });
    }

    runs.push({
      periodStart: start, periodEnd: end, payDate, status: paid ? 'PAID' : 'APPROVED',
      grossCents: gross, employeeTaxesCents: sum((i) => i.employeeFicaCents + i.federalWithholdingCents),
      netCents: net, employerTaxesCents: employerTaxes, entryId, paymentEntryId, items,
    });
  }

  postTaxDeposits(ledger, runs);
  return runs;
}

/**
 * Month-end accrual for wages earned in a pay period that straddles the
 * month end, reversed on the 1st. Keeps payroll expense in the month it was
 * earned (otherwise months with three period-ends would look 50% heavier).
 */
export function postMonthEndWageAccruals(ledger: LedgerBuilder, runs: PayrollRunRecord[], closedMonths: string[]) {
  for (const month of closedMonths) {
    const close = endOfMonth(month);
    const run = runs.find((r) => r.periodStart <= close && r.periodEnd > close);
    if (!run) continue;
    const share = daysBetween(run.periodStart, close).length / 14;
    const part = (f: (i: PayrollItemRecord) => number) => Math.round(run.items.reduce((s, i) => s + f(i), 0) * share);

    const gross = part((i) => i.grossCents);
    const employer = part((i) => i.employerFicaCents + i.futaCents + i.sutaCents);
    const federal = part((i) => i.employeeFicaCents + i.federalWithholdingCents + i.employerFicaCents);
    const unemployment = part((i) => i.futaCents + i.sutaCents);
    const net = gross + employer - federal - unemployment;
    const lines = [
      { account: '6000' as const, debit: gross },
      { account: '6010' as const, debit: employer },
      { account: '2200' as const, credit: net },
      { account: '2210' as const, credit: federal },
      { account: '2220' as const, credit: unemployment },
    ];
    ledger.post({
      date: close, source: 'PAYROLL', reference: `ACCR-${month}`,
      memo: `Accrued wages ${run.periodStart} – ${close} (${Math.round(share * 14)} of 14 days)`,
      lines,
    });
    ledger.post({
      date: addDays(close, 1), source: 'PAYROLL', reference: `ACCR-${month}-REV`,
      memo: `Reverse ${month} wage accrual`,
      lines: lines.map((l) => ({ account: l.account, debit: l.credit, credit: l.debit })),
    });
  }
}

/** Form 941 deposits (monthly depositor) and quarterly FUTA/SUTA payments. */
function postTaxDeposits(ledger: LedgerBuilder, runs: PayrollRunRecord[]) {
  const federalByMonth = new Map<string, number>();
  const unemploymentByQuarter = new Map<string, number>();

  for (const run of runs) {
    const federal = run.items.reduce((s, i) => s + i.employeeFicaCents + i.federalWithholdingCents + i.employerFicaCents, 0);
    const unemployment = run.items.reduce((s, i) => s + i.futaCents + i.sutaCents, 0);
    federalByMonth.set(monthKey(run.payDate), (federalByMonth.get(monthKey(run.payDate)) ?? 0) + federal);
    unemploymentByQuarter.set(quarterOf(run.payDate), (unemploymentByQuarter.get(quarterOf(run.payDate)) ?? 0) + unemployment);
  }

  for (const [month, amount] of federalByMonth) {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const due = nextBusinessDay(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-15`);
    if (due > AS_OF) continue;
    ledger.post({
      date: due, source: 'PAYROLL_TAX', reference: `EFTPS-${month}`,
      memo: `Federal tax deposit (Form 941) – ${month}`,
      lines: [
        { account: '2210', debit: amount },
        { account: '1000', credit: amount },
      ],
    });
  }

  const quarterDue: Record<string, string> = { Q1: '04-30', Q2: '07-31', Q3: '10-31', Q4: '01-31' };
  for (const [quarter, amount] of unemploymentByQuarter) {
    const [year, q] = quarter.split('-') as [string, string];
    const due = nextBusinessDay(`${q === 'Q4' ? Number(year) + 1 : year}-${quarterDue[q]}`);
    if (due > AS_OF) continue;
    ledger.post({
      date: due, source: 'PAYROLL_TAX', reference: `UI-${quarter}`,
      memo: `FUTA deposit and Texas Workforce Commission UI tax – ${quarter}`,
      lines: [
        { account: '2220', debit: amount },
        { account: '1000', credit: amount },
      ],
    });
  }
}
