import { RANDOM_SEED } from '../constants';
import { Random } from '../random';
import { simulateBanking } from './banking';
import { BillBook, type BillRecord } from './bills';
import { simulateCatering, type InvoiceRecord } from './catering';
import { closedMonths, simulateClosing } from './closing';
import { simulateExpenses } from './expenses';
import { LedgerBuilder, type PostedEntry } from './ledger';
import { simulateLoans, type ScheduledPayment } from './loans';
import { postMonthEndWageAccruals, simulatePayroll, type PayrollRunRecord } from './payroll';
import { remitSalesTax, simulateSales, type DailySalesRecord } from './sales';
import { monthKey } from '../dates';
import { simulateStartup } from './startup';
import { simulateInventory, type SimTransaction } from './inventory';

export interface SimulationResult {
  entries: PostedEntry[];
  bills: BillRecord[];
  loanPayments: ScheduledPayment[];
  payrollRuns: PayrollRunRecord[];
  dailySales: DailySalesRecord[];
  invoices: InvoiceRecord[];
  ledger: LedgerBuilder;
  inventory: SimTransaction[];
}

/**
 * Runs the full 18-month business simulation in memory. Pure and
 * deterministic: no database access, same output on every run.
 */
export function simulateBusiness(): SimulationResult {
  const rng = new Random(RANDOM_SEED);
  const ledger = new LedgerBuilder();
  const bills = new BillBook(ledger, rng);

  simulateStartup(ledger, bills);
  const loanPayments = simulateLoans(ledger);
  const dailySales = simulateSales(ledger, rng);
  simulateExpenses(bills, rng);
  const payrollRuns = simulatePayroll(ledger, rng);
  const invoices = simulateCatering(ledger);

  const taxByMonth = new Map<string, number>();
  const addTax = (day: string, cents: number) => taxByMonth.set(monthKey(day), (taxByMonth.get(monthKey(day)) ?? 0) + cents);
  for (const d of dailySales) addTax(d.date, d.salesTaxCents);
  for (const i of invoices) addTax(i.issueDate, i.taxCents);
  remitSalesTax(ledger, taxByMonth);

  simulateClosing(ledger, dailySales, invoices);
  const inventory = simulateInventory(ledger, bills.bills, dailySales, invoices).transactions;
  simulateBanking(ledger);
  postMonthEndWageAccruals(ledger, payrollRuns, closedMonths());

  assertSolvent(ledger);

  return { entries: ledger.all(), bills: bills.bills, loanPayments, payrollRuns, dailySales, invoices, ledger, inventory };
}

/** The operating account must never close a day overdrawn. */
function assertSolvent(ledger: LedgerBuilder) {
  for (const { date, balance } of ledger.dailyBalances('1000')) {
    if (balance < 0) {
      throw new Error(`Simulation overdrew checking on ${date} (balance ${(balance / 100).toFixed(2)}). Tune constants.ts.`);
    }
  }
  const inventory = ledger.dailyBalances('1200');
  for (const { date, balance } of inventory) {
    if (balance < 0) throw new Error(`Inventory went negative on ${date}. Tune COGS ratios or purchasing.`);
  }
}
