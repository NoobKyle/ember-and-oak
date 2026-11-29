import type { PrismaClient } from '@prisma/client';
import { balanceSheet, cashFlowStatement, trialBalance } from '../services/accounting/statements';
import { reconciliationSummary } from '../services/accounting/banking';
import { AS_OF, DAIRY_PRICE_INCREASE_DATE } from './seeds/constants';
import { addDays, endOfMonth, monthKey, monthsBetween, toDate } from './seeds/dates';

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface MonthlyPnl {
  month: string;
  closed: boolean;
  revenue: number;
  cogs: number;
  payroll: number;
  operating: number;
  depreciation: number;
  interest: number;
  netIncome: number;
  endingCash: number;
  lowestCash: number;
}

export interface VerificationReport {
  checks: CheckResult[];
  passed: boolean;
  balances: Record<string, { name: string; balance: number }>;
  monthly: MonthlyPnl[];
  facts: Record<string, string | number>;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const usd = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * Re-derives the books from the database and checks that the seeded history
 * is internally consistent: balanced double entry, sub-ledgers that tie to the
 * general ledger, no overdrawn days, and the business facts the story needs.
 */
export async function verifyDatabase(prisma: PrismaClient): Promise<VerificationReport> {
  const checks: CheckResult[] = [];
  const check = (name: string, passed: boolean, detail: string) => checks.push({ name, passed, detail });

  // ── 1. Referential integrity ──────────────────────────────────────────
  const fkViolations = await prisma.$queryRawUnsafe<unknown[]>('PRAGMA foreign_key_check;');
  check('Foreign keys intact', fkViolations.length === 0, `${fkViolations.length} violations`);

  const [orphanLines, orphanItems, orphanPayments] = await Promise.all([
    prisma.$queryRawUnsafe<{ n: bigint }[]>('SELECT COUNT(*) AS n FROM JournalLine l LEFT JOIN JournalEntry e ON e.id = l.entryId WHERE e.id IS NULL'),
    prisma.$queryRawUnsafe<{ n: bigint }[]>('SELECT COUNT(*) AS n FROM PayrollItem i LEFT JOIN PayrollRun r ON r.id = i.runId WHERE r.id IS NULL'),
    prisma.$queryRawUnsafe<{ n: bigint }[]>('SELECT COUNT(*) AS n FROM LoanPayment p LEFT JOIN Loan l ON l.id = p.loanId WHERE l.id IS NULL'),
  ]);
  const orphans = Number(orphanLines[0]!.n) + Number(orphanItems[0]!.n) + Number(orphanPayments[0]!.n);
  check('No orphaned child rows', orphans === 0, `${orphans} orphans across journal lines, payroll items, loan payments`);

  // ── 2. Double entry ───────────────────────────────────────────────────
  const accounts = await prisma.ledgerAccount.findMany();
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  // Reports count posted entries only; drafts never affect balances.
  const entries = await prisma.journalEntry.findMany({ where: { status: 'POSTED' }, include: { lines: true }, orderBy: [{ date: 'asc' }] });

  const unbalanced = entries.filter((e) => {
    const d = e.lines.reduce((s, l) => s + l.debitCents, 0);
    const c = e.lines.reduce((s, l) => s + l.creditCents, 0);
    return d !== c || d === 0;
  });
  check('Every journal entry balances', unbalanced.length === 0, `${entries.length} entries, ${unbalanced.length} unbalanced or empty`);

  const balanceByCode = new Map<string, number>();
  let trialDebits = 0;
  let trialCredits = 0;
  for (const e of entries) {
    for (const l of e.lines) {
      const code = accountById.get(l.accountId)!.code;
      balanceByCode.set(code, (balanceByCode.get(code) ?? 0) + l.debitCents - l.creditCents);
      trialDebits += l.debitCents;
      trialCredits += l.creditCents;
    }
  }
  check('Trial balance is zero', trialDebits === trialCredits, `debits ${usd(trialDebits)} = credits ${usd(trialCredits)}`);
  const bal = (code: string) => balanceByCode.get(code) ?? 0;

  // ── 3. Cash ───────────────────────────────────────────────────────────
  const cashId = accounts.find((a) => a.code === '1000')!.id;
  const cashByDay = new Map<string, number>();
  for (const e of entries) {
    for (const l of e.lines) {
      if (l.accountId !== cashId) continue;
      const day = iso(e.date);
      cashByDay.set(day, (cashByDay.get(day) ?? 0) + l.debitCents - l.creditCents);
    }
  }
  let running = 0;
  let lowest = { day: '', balance: Number.POSITIVE_INFINITY };
  const cashSeries = [...cashByDay.keys()].sort().map((day) => {
    running += cashByDay.get(day)!;
    if (running < lowest.balance) lowest = { day, balance: running };
    return { day, balance: running };
  });
  check('Checking never overdrawn', lowest.balance >= 0, `lowest close ${usd(lowest.balance)} on ${lowest.day}`);

  const inventoryId = accounts.find((a) => a.code === '1200')!.id;
  let inv = 0;
  let minInv = 0;
  for (const e of entries) for (const l of e.lines) if (l.accountId === inventoryId) { inv += l.debitCents - l.creditCents; minInv = Math.min(minInv, inv); }
  check('Inventory never negative', minInv >= 0, `ending inventory ${usd(inv)}`);

  // ── 4. Sub-ledgers tie to the general ledger ──────────────────────────
  const bills = await prisma.vendorBill.findMany({ include: { vendor: true } });
  const unpaid = bills.filter((b) => b.status !== 'PAID').reduce((s, b) => s + b.amountCents - b.paidCents, 0);
  check('AP ledger = unpaid vendor bills', -bal('2000') === unpaid, `GL ${usd(-bal('2000'))} vs bills ${usd(unpaid)}`);

  const sales = await prisma.dailySales.findMany({ orderBy: { date: 'asc' } });
  const invoices = await prisma.customerInvoice.findMany({ include: { customer: true } });
  const notYetRemitted = (d: Date) => `${monthKey(addDays(endOfMonth(monthKey(iso(d))), 1))}-20` > AS_OF;
  const unremitted =
    sales.filter((s) => notYetRemitted(s.date)).reduce((sum, s) => sum + s.salesTaxCents, 0) +
    invoices.filter((i) => notYetRemitted(i.issueDate)).reduce((sum, i) => sum + i.taxCents, 0);
  check('Sales tax payable = unremitted collections', -bal('2100') === unremitted, `GL ${usd(-bal('2100'))} vs POS + catering ${usd(unremitted)}`);

  const openAr = invoices.filter((i) => i.status !== 'PAID').reduce((s, i) => s + i.totalCents - i.paidCents, 0);
  check('AR ledger = open customer invoices', bal('1100') === openAr, `GL ${usd(bal('1100'))} vs invoices ${usd(openAr)} (${invoices.length} invoices)`);

  const loans = await prisma.loan.findMany({ include: { payments: { orderBy: { number: 'asc' } } } });
  for (const loan of loans) {
    const code = loan.type === 'SBA_7A' ? '2500' : '2510';
    const paid = loan.payments.filter((p) => p.paidOn);
    const expected = paid.length ? paid[paid.length - 1]!.balanceAfterCents : loan.principalCents;
    const scheduleTotal = loan.payments.reduce((s, p) => s + p.principalCents, 0);
    check(
      `Loan balance ties: ${loan.lender}`,
      -bal(code) === expected && scheduleTotal === loan.principalCents,
      `GL ${usd(-bal(code))} vs schedule ${usd(expected)}; ${paid.length}/${loan.termMonths} paid`,
    );
  }

  // ── 5. Source documents tie to their journal entries ──────────────────
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const codeOf = (accountId: string) => accountById.get(accountId)!.code;
  const salesMismatch = sales.filter((s) => {
    const e = s.entryId ? entryById.get(s.entryId) : undefined;
    if (!e) return true;
    const revenue = e.lines.filter((l) => codeOf(l.accountId).startsWith('40')).reduce((t, l) => t + l.creditCents, 0);
    const tax = e.lines.filter((l) => codeOf(l.accountId) === '2100').reduce((t, l) => t + l.creditCents, 0);
    return revenue !== s.netCents || tax !== s.salesTaxCents;
  });
  check('Daily sales tie to journal', salesMismatch.length === 0, `${sales.length} days, ${salesMismatch.length} mismatched`);

  const runs = await prisma.payrollRun.findMany({ include: { items: true } });
  const runMismatch = runs.filter((r) => {
    const e = r.entryId ? entryById.get(r.entryId) : undefined;
    const wages = e?.lines.filter((l) => codeOf(l.accountId) === '6000').reduce((t, l) => t + l.debitCents, 0);
    const items = r.items.reduce((t, i) => t + i.grossCents, 0);
    return wages !== r.grossCents || items !== r.grossCents;
  });
  check('Payroll runs tie to journal', runMismatch.length === 0, `${runs.length} runs, ${runMismatch.length} mismatched`);

  const billMismatch = bills.filter((b) => {
    const accrual = b.accrualEntryId ? entryById.get(b.accrualEntryId) : undefined;
    const accrued = accrual?.lines.filter((l) => codeOf(l.accountId) === '2000').reduce((t, l) => t + l.creditCents, 0);
    const paymentOk = b.status === 'PAID' ? Boolean(b.paymentEntryId && entryById.get(b.paymentEntryId)) : !b.paymentEntryId;
    return accrued !== b.amountCents || !paymentOk;
  });
  check('Vendor bills tie to journal', billMismatch.length === 0, `${bills.length} bills, ${billMismatch.length} mismatched`);

  // ── 6. Business facts ─────────────────────────────────────────────────
  const asOf = toDate(AS_OF);
  const [employees, vendors, events] = await Promise.all([
    prisma.employee.count({ where: { status: 'ACTIVE' } }),
    prisma.vendor.findMany(),
    prisma.companyEvent.findMany(),
  ]);
  check('Eight employees', employees === 8, `${employees} active employees`);
  check('At least 10 vendors', vendors.length >= 10, `${vendors.length} vendors`);

  const isOpen = (status: string) => status === 'OPEN' || status === 'PARTIAL';
  const overdue = bills.filter((b) => isOpen(b.status) && b.dueDate < asOf);
  check('Overdue invoices exist', overdue.length > 0, overdue.map((b) => `${b.vendor.name} ${b.billNumber} (${usd(b.amountCents)}, due ${iso(b.dueDate)})`).join('; '));

  const insurer = vendors.find((v) => v.category === 'INSURANCE');
  const daysToRenewal = insurer?.contractEndDate ? Math.round((insurer.contractEndDate.getTime() - asOf.getTime()) / 86_400_000) : -1;
  check('Insurance renewal approaching', daysToRenewal >= 0 && daysToRenewal <= 60, `${insurer?.name} expires in ${daysToRenewal} days`);

  const repairs = events.filter((e) => e.type === 'ISSUE' && /failure|repair/i.test(`${e.title} ${e.description}`));
  check('Unexpected repairs recorded', repairs.length >= 1, repairs.map((e) => e.title).join('; '));

  const dairyId = vendors.find((v) => v.category === 'DAIRY')!.id;
  const dairyShare = (from: string, to: string) => {
    const spend = bills.filter((b) => b.vendorId === dairyId && iso(b.issueDate) >= from && iso(b.issueDate) < to).reduce((s, b) => s + b.amountCents, 0);
    const revenue = sales.filter((s) => iso(s.date) >= from && iso(s.date) < to).reduce((s, d) => s + d.netCents, 0);
    return spend / revenue;
  };
  const before = dairyShare('2025-09-01', DAIRY_PRICE_INCREASE_DATE);
  const after = dairyShare(DAIRY_PRICE_INCREASE_DATE, '2026-04-01');
  check('Dairy price increase visible', after > before * 1.04, `dairy cost ${(before * 100).toFixed(2)}% → ${(after * 100).toFixed(2)}% of sales (Mar 2026)`);

  const salesMonths = new Set(sales.map((s) => monthKey(iso(s.date))));
  check('18 months of sales history', salesMonths.size === 18, `${salesMonths.size} months (${[...salesMonths][0]} – ${[...salesMonths].at(-1)})`);

  const [maintenance, compliance, periods, reviewsDue] = await Promise.all([
    prisma.maintenanceTask.count(), prisma.complianceItem.count(), prisma.accountingPeriod.count(),
    prisma.employee.count({ where: { nextReviewOn: { not: null } } }),
  ]);
  check('Operations records populated', maintenance > 0 && compliance > 0 && periods >= 18 && reviewsDue > 0,
    `${maintenance} maintenance tasks, ${compliance} compliance items, ${periods} accounting periods, ${reviewsDue} review dates`);
  const overdueAr = invoices.filter((i) => isOpen(i.status) && i.dueDate < asOf);
  check('Overdue receivable exists', overdueAr.length > 0, overdueAr.map((i) => `${i.customer.name} ${i.invoiceNumber} (${usd(i.totalCents)})`).join('; '));

  // ── 7. Finance module integrity ───────────────────────────────────────
  const companyId = (await prisma.company.findFirstOrThrow()).id;
  const [billLines, billPayments, invoiceLines, invoicePayments] = await Promise.all([
    prisma.vendorBillLine.groupBy({ by: ['billId'], _sum: { amountCents: true } }),
    prisma.vendorPayment.groupBy({ by: ['billId'], _sum: { amountCents: true } }),
    prisma.invoiceLine.groupBy({ by: ['invoiceId'], _sum: { amountCents: true } }),
    prisma.customerPayment.groupBy({ by: ['invoiceId'], _sum: { amountCents: true } }),
  ]);
  const sumOf = (rows: Array<{ _sum: { amountCents: number | null } } & Record<string, unknown>>, key: string) =>
    new Map(rows.map((r) => [String(r[key]), r._sum.amountCents ?? 0]));
  const lineSum = sumOf(billLines, 'billId');
  const paySum = sumOf(billPayments, 'billId');
  const badBills = bills.filter((b) => lineSum.get(b.id) !== b.amountCents || (paySum.get(b.id) ?? 0) !== b.paidCents);
  check('Bill lines and payments tie to bill totals', badBills.length === 0, `${bills.length} bills, ${badBills.length} mismatched`);
  const invLineSum = sumOf(invoiceLines, 'invoiceId');
  const invPaySum = sumOf(invoicePayments, 'invoiceId');
  const badInvoices = invoices.filter((i) => invLineSum.get(i.id) !== i.subtotalCents || (invPaySum.get(i.id) ?? 0) !== i.paidCents || i.subtotalCents + i.taxCents !== i.totalCents);
  check('Invoice lines and payments tie to invoice totals', badInvoices.length === 0, `${invoices.length} invoices, ${badInvoices.length} mismatched`);

  const monthEnds = monthsBetween('2025-01', monthKey(AS_OF)).map((m) => (endOfMonth(m) <= AS_OF ? endOfMonth(m) : AS_OF));
  const sheets = await Promise.all(monthEnds.map((d) => balanceSheet(companyId, d)));
  const unbalancedSheets = sheets.filter((b) => !b.balanced);
  check('Balance sheet balances at every month-end', unbalancedSheets.length === 0,
    `${sheets.length} dates checked; at ${AS_OF}: assets ${usd(sheets.at(-1)!.assets.total)} = liabilities + equity ${usd(sheets.at(-1)!.totalLiabilitiesAndEquity)}`);

  const tb = await trialBalance(companyId, AS_OF);
  check('Trial balance report balances', tb.balanced, `debits ${usd(tb.totalDebits)} = credits ${usd(tb.totalCredits)}`);

  const cf = await cashFlowStatement(companyId, { from: '2025-01-01', to: AS_OF });
  check('Cash flow statement reconciles to cash', cf.reconciles,
    `operating ${usd(cf.sections[0]!.totalCents)}, investing ${usd(cf.sections[1]!.totalCents)}, financing ${usd(cf.sections[2]!.totalCents)} = Δcash ${usd(cf.netChangeCents)}`);

  const budget = await prisma.budget.findFirst({ where: { status: 'ACTIVE' }, include: { lines: true } });
  const budgetMonths = new Set(budget?.lines.map((l) => l.month));
  check('Active budget covers all 12 months', Boolean(budget) && budgetMonths.size === 12, `${budget?.name ?? 'none'}: ${budget?.lines.length ?? 0} lines`);

  const recs = await prisma.bankReconciliation.findMany({ orderBy: { statementDate: 'asc' } });
  const recSummaries = await Promise.all(recs.map((r) => reconciliationSummary(companyId, r.id)));
  const completedOk = recSummaries.filter((r) => r.status === 'COMPLETED').every((r) => r.differenceCents === 0 && r.unrecordedBankItems.length === 0);
  check('Completed bank reconciliations are exact', recs.length > 0 && completedOk,
    recSummaries.map((r) => `${r.statementDate} ${r.status.toLowerCase()} diff ${usd(r.differenceCents)} (${r.unrecordedBankItems.length} unrecorded)`).join('; '));

  const activeLoans = loans.filter((l) => l.status === 'ACTIVE');
  check('Financing obligations outstanding', activeLoans.length >= 1, activeLoans.map((l) => `${l.lender} ${usd(-bal(l.type === 'SBA_7A' ? '2500' : '2510'))}`).join('; '));

  // ── Summary ───────────────────────────────────────────────────────────
  const monthly = buildMonthly(entries, accountById, cashSeries);
  const closed = monthly.filter((m) => m.closed);
  const facts: Record<string, string | number> = {
    asOf: AS_OF,
    totalRevenue: usd(closed.reduce((s, m) => s + m.revenue, 0)),
    netIncomeClosedPeriods: usd(closed.reduce((s, m) => s + m.netIncome, 0)),
    endingCash: usd(bal('1000')),
    lowestCash: `${usd(lowest.balance)} on ${lowest.day}`,
    accountsPayable: usd(-bal('2000')),
    accountsReceivable: usd(bal('1100')),
    overdueBills: overdue.length,
    ownerContributions: usd(-bal('3000')),
    ownerDistributions: usd(bal('3100')),
  };
  const balances = Object.fromEntries(
    accounts.sort((a, b) => a.code.localeCompare(b.code)).map((a) => [a.code, { name: a.name, balance: bal(a.code) }]),
  );

  return { checks, passed: checks.every((c) => c.passed), balances, monthly, facts };
}

function buildMonthly(
  entries: Array<{ date: Date; lines: Array<{ accountId: string; debitCents: number; creditCents: number }> }>,
  accountById: Map<string, { code: string; type: string }>,
  cashSeries: Array<{ day: string; balance: number }>,
): MonthlyPnl[] {
  const rows = new Map<string, MonthlyPnl>();
  for (const e of entries) {
    const month = monthKey(iso(e.date));
    const row = rows.get(month) ?? {
      month, closed: endOfMonth(month) <= AS_OF, revenue: 0, cogs: 0, payroll: 0, operating: 0,
      depreciation: 0, interest: 0, netIncome: 0, endingCash: 0, lowestCash: 0,
    };
    for (const l of e.lines) {
      const { code, type } = accountById.get(l.accountId)!;
      const amount = l.debitCents - l.creditCents;
      if (type === 'REVENUE') row.revenue -= amount;
      else if (type !== 'EXPENSE') continue;
      else if (code.startsWith('5')) row.cogs += amount;
      else if (code === '6000' || code === '6010') row.payroll += amount;
      else if (code === '6900') row.depreciation += amount;
      else if (code === '7000') row.interest += amount;
      else row.operating += amount;
    }
    rows.set(month, row);
  }
  for (const row of rows.values()) {
    row.netIncome = row.revenue - row.cogs - row.payroll - row.operating - row.depreciation - row.interest;
    const days = cashSeries.filter((c) => c.day.startsWith(row.month));
    row.endingCash = days.at(-1)?.balance ?? 0;
    row.lowestCash = Math.min(...days.map((d) => d.balance));
  }
  return [...rows.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function formatReport(report: VerificationReport): string {
  const out: string[] = [];
  const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : '—');
  out.push('Consistency checks');
  for (const c of report.checks) out.push(`  ${c.passed ? '✔' : '✘'} ${c.name} — ${c.detail}`);

  out.push('', 'Monthly results (open = not yet closed: no COGS, depreciation or month-end accruals)');
  out.push('  month     revenue    COGS%  payroll%   operating   net income   ending cash   lowest cash');
  for (const m of report.monthly) {
    out.push(
      `  ${m.month}${m.closed ? ' ' : '*'} ${usd(m.revenue).padStart(10)} ${pct(m.cogs, m.revenue).padStart(7)} ${pct(m.payroll, m.revenue).padStart(8)} ` +
        `${usd(m.operating + m.depreciation + m.interest).padStart(11)} ${usd(m.netIncome).padStart(12)} ${usd(m.endingCash).padStart(13)} ${usd(m.lowestCash).padStart(13)}`,
    );
  }
  out.push('  * open period');

  out.push('', 'Key facts');
  for (const [k, v] of Object.entries(report.facts)) out.push(`  ${k}: ${v}`);

  out.push('', 'Trial balance (debit-positive)');
  for (const [code, a] of Object.entries(report.balances)) if (a.balance !== 0) out.push(`  ${code} ${a.name.padEnd(36)} ${usd(a.balance).padStart(12)}`);

  out.push('', report.passed ? 'All checks passed.' : 'VERIFICATION FAILED');
  return out.join('\n');
}
