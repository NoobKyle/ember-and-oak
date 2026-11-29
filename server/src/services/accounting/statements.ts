import { allocateCents, expenseGroupOf } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, endOfDayMs, monthEnd, monthLabel, monthOf, shiftMonth, toIsoDay } from '../../utils/dates';
import { accountMovements, loadAccounts, type AccountRow, type Movement } from './ledger';

/**
 * Financial statements, all derived from posted journal lines.
 * Amounts are integer cents. Revenue, liability and equity amounts are
 * presented on their natural (credit) side as positive numbers.
 */

export interface DateRange {
  from: string;
  to: string;
}

const signed = (m: Movement | undefined) => (m ? m.debitCents - m.creditCents : 0);

// ── Income statement ──────────────────────────────────────────────────────

export interface StatementColumn {
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface StatementRow {
  code: string;
  name: string;
  category: string | null;
  amounts: number[];
}

export interface StatementSection {
  key: string;
  label: string;
  rows: StatementRow[];
  totals: number[];
}

function monthColumns(range: DateRange): StatementColumn[] {
  const cols: StatementColumn[] = [];
  for (let m = monthOf(range.from); m <= monthOf(range.to); m = shiftMonth(m, 1)) {
    const from = m === monthOf(range.from) ? range.from : `${m}-01`;
    const to = m === monthOf(range.to) ? range.to : monthEnd(m);
    cols.push({ key: m, label: monthLabel(m, 'short') + ` ${m.slice(2, 4)}`, from, to });
  }
  return cols;
}

/** The same-length window immediately before the range. */
export function priorRange(range: DateRange): DateRange {
  const days = daysBetween(range.from, range.to);
  const to = addDays(range.from, -1);
  return { from: addDays(to, -days), to };
}

const INCOME_SECTIONS: Array<{ key: string; label: string; match: (a: AccountRow) => boolean; sign: 1 | -1 }> = [
  { key: 'revenue', label: 'Revenue', match: (a) => a.type === 'REVENUE' && a.subtype !== 'OTHER_INCOME', sign: -1 },
  { key: 'cogs', label: 'Cost of goods sold', match: (a) => a.subtype === 'COGS', sign: 1 },
  { key: 'operating', label: 'Operating expenses', match: (a) => a.type === 'EXPENSE' && a.subtype !== 'COGS' && a.subtype !== 'OTHER_EXPENSE', sign: 1 },
  { key: 'otherIncome', label: 'Other income', match: (a) => a.type === 'REVENUE' && a.subtype === 'OTHER_INCOME', sign: -1 },
  { key: 'otherExpense', label: 'Other expense', match: (a) => a.subtype === 'OTHER_EXPENSE', sign: 1 },
];

export async function incomeStatement(companyId: string, range: DateRange, options: { columns?: 'total' | 'month'; compare?: 'none' | 'prior' } = {}) {
  if (range.from > range.to) throw AppError.badRequest('Start date must be on or before end date');
  const columns: StatementColumn[] =
    options.columns === 'month' ? monthColumns(range) : [{ key: 'total', label: 'Total', from: range.from, to: range.to }];
  if (options.compare === 'prior') {
    const p = priorRange(range);
    columns.push({ key: 'prior', label: 'Prior period', ...p });
  }
  const [accounts, ...moves] = await Promise.all([loadAccounts(companyId), ...columns.map((c) => accountMovements(companyId, c))]);

  const sections: StatementSection[] = INCOME_SECTIONS.map((s) => {
    const rows = accounts
      .filter(s.match)
      .map((a) => ({ code: a.code, name: a.name, category: a.reportingCategory, amounts: moves.map((m) => s.sign * signed(m.get(a.code))) }))
      .filter((r) => r.amounts.some((v) => v !== 0));
    return { key: s.key, label: s.label, rows, totals: columns.map((_, i) => rows.reduce((t, r) => t + r.amounts[i]!, 0)) };
  });
  const total = (key: string) => sections.find((s) => s.key === key)!.totals;
  const map = (f: (i: number) => number) => columns.map((_, i) => f(i));
  const grossProfit = map((i) => total('revenue')[i]! - total('cogs')[i]!);
  const operatingIncome = map((i) => grossProfit[i]! - total('operating')[i]!);
  const netIncome = map((i) => operatingIncome[i]! + total('otherIncome')[i]! - total('otherExpense')[i]!);

  return { range, columns, sections, grossProfit, operatingIncome, netIncome };
}

/** Net income for a range: revenue minus expenses (posted entries only). */
export async function netIncome(companyId: string, range: { from?: string; to: string }) {
  const [accounts, moves] = await Promise.all([loadAccounts(companyId), accountMovements(companyId, range)]);
  return -accounts.filter((a) => a.type === 'REVENUE' || a.type === 'EXPENSE').reduce((s, a) => s + signed(moves.get(a.code)), 0);
}

// ── Balance sheet ─────────────────────────────────────────────────────────

const CURRENT_ASSETS = ['CASH', 'RECEIVABLE', 'INVENTORY', 'PREPAID'];

export async function balanceSheet(companyId: string, asOf: string) {
  const [accounts, moves] = await Promise.all([loadAccounts(companyId), accountMovements(companyId, { to: asOf })]);
  const bal = (a: AccountRow) => signed(moves.get(a.code));
  const line = (a: AccountRow, amount: number) => ({ code: a.code, name: a.name, category: a.reportingCategory, amountCents: amount });
  const nonZero = <T extends { amountCents: number }>(rows: T[]) => rows.filter((r) => r.amountCents !== 0);

  const assets = accounts.filter((a) => a.type === 'ASSET');
  const currentAssets = nonZero(assets.filter((a) => CURRENT_ASSETS.includes(a.subtype ?? '')).map((a) => line(a, bal(a))));
  const longTermAssets = nonZero(assets.filter((a) => !CURRENT_ASSETS.includes(a.subtype ?? '')).map((a) => line(a, bal(a))));

  const liabilities = accounts.filter((a) => a.type === 'LIABILITY');
  const currentLiabilities = nonZero(liabilities.filter((a) => a.subtype === 'CURRENT_LIABILITY').map((a) => line(a, -bal(a))));
  const longTermLiabilities = nonZero(liabilities.filter((a) => a.subtype !== 'CURRENT_LIABILITY').map((a) => line(a, -bal(a))));

  // Retained earnings = cumulative net income (there are no closing entries; it is computed).
  const yearStart = `${asOf.slice(0, 4)}-01-01`;
  const [priorEarnings, currentEarnings] = await Promise.all([
    netIncome(companyId, { to: addDays(yearStart, -1) }),
    netIncome(companyId, { from: yearStart, to: asOf }),
  ]);
  const equityAccounts = accounts.filter((a) => a.type === 'EQUITY');
  const retained = equityAccounts.find((a) => a.subtype === 'RETAINED_EARNINGS');
  const equity = [
    ...equityAccounts.filter((a) => a.subtype !== 'RETAINED_EARNINGS').map((a) => line(a, -bal(a))),
    { code: retained?.code ?? '3900', name: 'Retained earnings (prior years)', category: 'Retained earnings', amountCents: priorEarnings - (retained ? bal(retained) : 0) },
    { code: '', name: `Net income (${asOf.slice(0, 4)} to date)`, category: 'Current year earnings', amountCents: currentEarnings },
  ];

  const sum = (rows: Array<{ amountCents: number }>) => rows.reduce((s, r) => s + r.amountCents, 0);
  const totalAssets = sum(currentAssets) + sum(longTermAssets);
  const totalLiabilities = sum(currentLiabilities) + sum(longTermLiabilities);
  const totalEquity = sum(equity);
  return {
    asOf,
    assets: { current: currentAssets, longTerm: longTermAssets, totalCurrent: sum(currentAssets), total: totalAssets },
    liabilities: { current: currentLiabilities, longTerm: longTermLiabilities, totalCurrent: sum(currentLiabilities), total: totalLiabilities },
    equity: { lines: nonZero(equity), total: totalEquity },
    totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
    difference: totalAssets - (totalLiabilities + totalEquity),
    balanced: totalAssets === totalLiabilities + totalEquity,
  };
}

// ── Cash flow (direct method) ─────────────────────────────────────────────

type CashCategory = 'operating' | 'investing' | 'financing';

function classify(a: AccountRow, amount: number): { category: CashCategory; label: string } {
  const st = a.subtype ?? '';
  if (st === 'FIXED_ASSET' || st === 'CONTRA_ASSET') return { category: 'investing', label: 'Purchases of equipment and improvements' };
  if (st === 'OTHER_ASSET') return { category: 'investing', label: 'Deposits paid' };
  if (st === 'LONG_TERM_LIABILITY') return { category: 'financing', label: amount >= 0 ? 'Loan proceeds' : 'Loan principal repayments' };
  if (st === 'CONTRIBUTED_CAPITAL') return { category: 'financing', label: 'Owner contributions' };
  if (st === 'DISTRIBUTIONS') return { category: 'financing', label: 'Owner distributions' };
  if (a.type === 'REVENUE' && st === 'OTHER_INCOME') return { category: 'operating', label: 'Interest received' };
  if (a.type === 'REVENUE' || st === 'RECEIVABLE') return { category: 'operating', label: 'Receipts from customers' };
  if (a.code === '2100') return { category: 'operating', label: 'Sales tax collected less remitted' };
  if (['2200', '2210', '2220', '6000', '6010'].includes(a.code)) return { category: 'operating', label: 'Wages and payroll taxes' };
  if (st === 'OTHER_EXPENSE') return { category: 'operating', label: 'Interest paid' };
  return { category: 'operating', label: 'Payments to suppliers and for operating expenses' };
}

export async function cashFlowStatement(companyId: string, range: DateRange) {
  if (range.from > range.to) throw AppError.badRequest('Start date must be on or before end date');
  const accounts = await loadAccounts(companyId);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const cashIds = new Set(accounts.filter((a) => a.subtype === 'CASH').map((a) => a.id));
  const apId = accounts.find((a) => a.code === '2000')?.id;

  const entries = await prisma.journalEntry.findMany({
    where: { companyId, status: 'POSTED', date: { gte: new Date(`${range.from}T00:00:00Z`), lte: new Date(endOfDayMs(range.to)) } },
    include: { lines: true },
  });
  // AP settled by a payment takes the character of what the bill bought.
  const payments = await prisma.vendorPayment.findMany({
    where: { entryId: { in: entries.map((e) => e.id) } },
    include: { bill: { include: { lines: true } } },
  });
  const billLinesByEntry = new Map(payments.map((p) => [p.entryId, p.bill.lines]));

  const items = new Map<string, { category: CashCategory; label: string; amountCents: number }>();
  const add = (category: CashCategory, label: string, amount: number) => {
    const key = `${category}:${label}`;
    const item = items.get(key) ?? { category, label, amountCents: 0 };
    item.amountCents += amount;
    items.set(key, item);
  };
  const nonCash: Array<{ label: string; amountCents: number }> = [];

  for (const e of entries) {
    const cashDelta = e.lines.filter((l) => cashIds.has(l.accountId)).reduce((s, l) => s + l.debitCents - l.creditCents, 0);
    const others = e.lines.filter((l) => !cashIds.has(l.accountId));
    if (cashDelta === 0) {
      // Non-cash financing of assets is disclosed separately.
      const financedAsset = others.some((l) => byId.get(l.accountId)?.subtype === 'FIXED_ASSET' && l.debitCents > 0)
        && others.some((l) => byId.get(l.accountId)?.subtype === 'LONG_TERM_LIABILITY' && l.creditCents > 0);
      if (financedAsset) nonCash.push({ label: `Equipment acquired with financing (${toIsoDay(e.date)})`, amountCents: others.filter((l) => l.debitCents > 0).reduce((s, l) => s + l.debitCents, 0) });
      continue;
    }
    for (const l of others) {
      const effect = l.creditCents - l.debitCents; // cash effect of this offsetting line
      const account = byId.get(l.accountId)!;
      const billLines = l.accountId === apId ? billLinesByEntry.get(e.id) : undefined;
      if (billLines && billLines.length) {
        const parts = allocateCents(effect, billLines.map((b) => b.amountCents));
        billLines.forEach((b, i) => {
          const c = classify(byId.get(b.accountId)!, parts[i]!);
          add(c.category, c.label, parts[i]!);
        });
      } else {
        const c = classify(account, effect);
        add(c.category, c.label, effect);
      }
    }
  }

  const sectionDefs: Array<{ key: CashCategory; label: string }> = [
    { key: 'operating', label: 'Cash flows from operating activities' },
    { key: 'investing', label: 'Cash flows from investing activities' },
    { key: 'financing', label: 'Cash flows from financing activities' },
  ];
  const sections = sectionDefs.map((s) => {
    const rows = [...items.values()].filter((i) => i.category === s.key && i.amountCents !== 0).sort((a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents));
    return { key: s.key, label: s.label, items: rows.map(({ label, amountCents }) => ({ label, amountCents })), totalCents: rows.reduce((t, r) => t + r.amountCents, 0) };
  });
  const netChange = sections.reduce((s, x) => s + x.totalCents, 0);

  const [opening, closing] = await Promise.all([
    accountMovements(companyId, { to: addDays(range.from, -1) }),
    accountMovements(companyId, { to: range.to }),
  ]);
  const cashTotal = (m: Map<string, Movement>) => accounts.filter((a) => a.subtype === 'CASH').reduce((s, a) => s + signed(m.get(a.code)), 0);
  const beginning = cashTotal(opening);
  const ending = cashTotal(closing);
  const [ni] = (await incomeStatement(companyId, range)).netIncome;
  return {
    range, sections, nonCash,
    netChangeCents: netChange, beginningCashCents: beginning, endingCashCents: ending,
    reconciles: beginning + netChange === ending,
    netIncomeCents: ni!,
  };
}

// ── Trial balance & general ledger ────────────────────────────────────────

export async function trialBalance(companyId: string, asOf: string) {
  const [accounts, moves] = await Promise.all([loadAccounts(companyId), accountMovements(companyId, { to: asOf })]);
  const rows = accounts
    .map((a) => {
      const m = moves.get(a.code);
      const b = signed(m);
      return { code: a.code, name: a.name, type: a.type, debitCents: b > 0 ? b : 0, creditCents: b < 0 ? -b : 0 };
    })
    .filter((r) => r.debitCents !== 0 || r.creditCents !== 0);
  const totalDebits = rows.reduce((s, r) => s + r.debitCents, 0);
  const totalCredits = rows.reduce((s, r) => s + r.creditCents, 0);
  return { asOf, rows, totalDebits, totalCredits, balanced: totalDebits === totalCredits };
}

const GL_LINE_LIMIT = 5_000;

export async function generalLedger(companyId: string, range: DateRange, accountId?: string) {
  const accounts = (await loadAccounts(companyId)).filter((a) => !accountId || a.id === accountId);
  if (accountId && accounts.length === 0) throw AppError.notFound('Account not found');
  const [opening, lines] = await Promise.all([
    accountMovements(companyId, { to: addDays(range.from, -1) }),
    prisma.journalLine.findMany({
      where: {
        accountId: { in: accounts.map((a) => a.id) },
        entry: { companyId, status: 'POSTED', date: { gte: new Date(`${range.from}T00:00:00Z`), lte: new Date(endOfDayMs(range.to)) } },
      },
      include: { entry: true, vendor: { select: { name: true } } },
      orderBy: [{ entry: { date: 'asc' } }, { entry: { entryNumber: 'asc' } }],
      take: GL_LINE_LIMIT + 1,
    }),
  ]);
  const truncated = lines.length > GL_LINE_LIMIT;
  const byAccount = new Map<string, typeof lines>();
  for (const l of lines.slice(0, GL_LINE_LIMIT)) byAccount.set(l.accountId, [...(byAccount.get(l.accountId) ?? []), l]);

  const sections = accounts
    .map((a) => {
      const open = signed(opening.get(a.code));
      let running = open;
      const rows = (byAccount.get(a.id) ?? []).map((l) => {
        running += l.debitCents - l.creditCents;
        return {
          entryId: l.entryId, number: `JE-${String(l.entry.entryNumber).padStart(5, '0')}`, date: toIsoDay(l.entry.date),
          memo: l.memo ?? l.entry.memo, reference: l.entry.reference, vendor: l.vendor?.name ?? null,
          debitCents: l.debitCents, creditCents: l.creditCents, balanceCents: running,
        };
      });
      return {
        accountId: a.id, code: a.code, name: a.name, normalBalance: a.normalBalance,
        openingCents: open, closingCents: running,
        debitsCents: rows.reduce((s, r) => s + r.debitCents, 0), creditsCents: rows.reduce((s, r) => s + r.creditCents, 0),
        lines: rows,
      };
    })
    .filter((s) => accountId || s.lines.length > 0 || s.openingCents !== 0);
  return { range, accounts: sections, truncated };
}

// ── Expense report ────────────────────────────────────────────────────────

export async function expenseReport(companyId: string, range: DateRange) {
  const [accounts, moves, vendorLines] = await Promise.all([
    loadAccounts(companyId),
    accountMovements(companyId, range),
    prisma.$queryRaw<Array<{ vendorId: string; name: string; amount: bigint | number }>>`
      SELECT v.id AS vendorId, v.name AS name, SUM(l.debitCents - l.creditCents) AS amount
      FROM JournalLine l
      JOIN JournalEntry e ON e.id = l.entryId
      JOIN LedgerAccount a ON a.id = l.accountId
      JOIN Vendor v ON v.id = l.vendorId
      WHERE e.companyId = ${companyId} AND e.status = 'POSTED' AND a.type IN ('EXPENSE', 'ASSET') AND a.subtype NOT IN ('CASH', 'RECEIVABLE')
        AND e.date >= ${new Date(`${range.from}T00:00:00Z`).getTime()} AND e.date <= ${endOfDayMs(range.to)}
      GROUP BY v.id
      HAVING amount > 0
      ORDER BY amount DESC`,
  ]);
  const revenue = -accounts.filter((a) => a.type === 'REVENUE').reduce((s, a) => s + signed(moves.get(a.code)), 0);
  const rows = accounts
    .filter((a) => a.type === 'EXPENSE')
    .map((a) => ({ code: a.code, name: a.name, category: a.reportingCategory ?? a.name, group: expenseGroupOf(a.code), amountCents: signed(moves.get(a.code)) }))
    .filter((r) => r.amountCents !== 0)
    .sort((a, b) => b.amountCents - a.amountCents);
  const total = rows.reduce((s, r) => s + r.amountCents, 0);
  const categories = new Map<string, number>();
  for (const r of rows) categories.set(r.category, (categories.get(r.category) ?? 0) + r.amountCents);
  return {
    range,
    revenueCents: revenue,
    totalCents: total,
    accounts: rows,
    categories: [...categories].map(([category, amountCents]) => ({ category, amountCents })).sort((a, b) => b.amountCents - a.amountCents),
    vendors: vendorLines.map((v) => ({ vendorId: v.vendorId, name: v.name, amountCents: Number(v.amount) })),
  };
}
