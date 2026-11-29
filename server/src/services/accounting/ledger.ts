import { expenseGroupOf, type ExpenseGroupKey } from '@ember/shared';
import { prisma } from '../../database/client';
import { addDays, endOfDayMs } from '../../utils/dates';

/**
 * Core general-ledger queries. Every figure in the application derives from
 * these, and they count POSTED entries only (drafts never affect balances).
 * SQLite stores Prisma DateTime values as epoch milliseconds.
 */

const startOfDayMs = (day: string) => new Date(`${day}T00:00:00.000Z`).getTime();

export interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: string;
  subtype: string | null;
  normalBalance: string;
  reportingCategory: string | null;
  parentCode: string | null;
  isActive: boolean;
  isSystem: boolean;
}

export async function loadAccounts(companyId: string): Promise<AccountRow[]> {
  return prisma.ledgerAccount.findMany({
    where: { companyId },
    orderBy: { code: 'asc' },
    select: {
      id: true, code: true, name: true, type: true, subtype: true, normalBalance: true,
      reportingCategory: true, parentCode: true, isActive: true, isSystem: true,
    },
  });
}

export interface Movement {
  debitCents: number;
  creditCents: number;
}

/** Debit/credit totals per account code over an optional date range (inclusive). */
export async function accountMovements(companyId: string, range: { from?: string; to?: string } = {}): Promise<Map<string, Movement>> {
  const fromMs = range.from ? startOfDayMs(range.from) : 0;
  const toMs = range.to ? endOfDayMs(range.to) : Number.MAX_SAFE_INTEGER;
  const rows = await prisma.$queryRaw<Array<{ code: string; debit: bigint | number; credit: bigint | number }>>`
    SELECT a.code AS code, SUM(l.debitCents) AS debit, SUM(l.creditCents) AS credit
    FROM JournalLine l
    JOIN JournalEntry e ON e.id = l.entryId
    JOIN LedgerAccount a ON a.id = l.accountId
    WHERE e.companyId = ${companyId} AND e.status = 'POSTED' AND e.date >= ${fromMs} AND e.date <= ${toMs}
    GROUP BY a.code`;
  return new Map(rows.map((r) => [String(r.code), { debitCents: Number(r.debit), creditCents: Number(r.credit) }]));
}

/** Debit-positive balance of each account at the end of `asOf`. */
export async function accountBalances(companyId: string, asOf: string): Promise<Map<string, number>> {
  const moves = await accountMovements(companyId, { to: asOf });
  return new Map([...moves].map(([code, m]) => [code, m.debitCents - m.creditCents]));
}

/** Balance presented on its normal side (credit accounts shown positive when in credit). */
export function naturalBalance(debitPositive: number, normalBalance: string): number {
  return normalBalance === 'CREDIT' ? -debitPositive : debitPositive;
}

export interface MonthlyAccountTotal {
  month: string;
  code: string;
  name: string;
  type: string;
  debitCents: number;
  creditCents: number;
}

export async function monthlyAccountTotals(companyId: string): Promise<MonthlyAccountTotal[]> {
  const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT strftime('%Y-%m', e.date / 1000, 'unixepoch') AS month,
           a.code AS code, a.name AS name, a.type AS type,
           SUM(l.debitCents) AS debit, SUM(l.creditCents) AS credit
    FROM JournalLine l
    JOIN JournalEntry e ON e.id = l.entryId
    JOIN LedgerAccount a ON a.id = l.accountId
    WHERE e.companyId = ${companyId} AND e.status = 'POSTED'
    GROUP BY month, a.code
    ORDER BY month, a.code`;
  return rows.map((r) => ({
    month: String(r.month), code: String(r.code), name: String(r.name), type: String(r.type),
    debitCents: Number(r.debit), creditCents: Number(r.credit),
  }));
}

/**
 * Cash in / out per month across all cash accounts. Entries that only move
 * money between cash accounts (e.g. checking → savings) net to zero and are excluded.
 */
export async function cashMovementsByMonth(companyId: string): Promise<Map<string, { cashIn: number; cashOut: number }>> {
  const rows = await prisma.$queryRaw<Array<{ month: string; delta: bigint | number }>>`
    SELECT strftime('%Y-%m', e.date / 1000, 'unixepoch') AS month, SUM(l.debitCents - l.creditCents) AS delta
    FROM JournalLine l
    JOIN JournalEntry e ON e.id = l.entryId
    JOIN LedgerAccount a ON a.id = l.accountId
    WHERE e.companyId = ${companyId} AND e.status = 'POSTED' AND a.subtype = 'CASH'
    GROUP BY e.id
    HAVING delta != 0`;
  const out = new Map<string, { cashIn: number; cashOut: number }>();
  for (const r of rows) {
    const delta = Number(r.delta);
    const m = out.get(r.month) ?? { cashIn: 0, cashOut: 0 };
    if (delta > 0) m.cashIn += delta;
    else m.cashOut -= delta;
    out.set(r.month, m);
  }
  return out;
}

/** Total of all cash accounts (checking + savings) at the end of a day. */
export async function cashBalance(companyId: string, asOf: string): Promise<number> {
  const [accounts, balances] = await Promise.all([loadAccounts(companyId), accountBalances(companyId, asOf)]);
  return accounts.filter((a) => a.subtype === 'CASH').reduce((s, a) => s + (balances.get(a.code) ?? 0), 0);
}

export const dayBefore = (day: string) => addDays(day, -1);

// ── Monthly income statement by expense group (dashboard) ─────────────────

export interface MonthlyResult {
  revenue: number;
  expenses: Record<ExpenseGroupKey, number>;
  totalExpenses: number;
  operatingIncome: number;
  netIncome: number;
  byAccount: Array<{ code: string; name: string; group: ExpenseGroupKey; amountCents: number }>;
}

const emptyGroups = (): Record<ExpenseGroupKey, number> => ({
  cogs: 0, payroll: 0, occupancy: 0, operating: 0, depreciation: 0, interest: 0,
});

/** Folds account totals into an income statement per month. */
export function incomeStatementByMonth(totals: MonthlyAccountTotal[]): Map<string, MonthlyResult> {
  const months = new Map<string, MonthlyResult>();
  for (const t of totals) {
    if (t.type !== 'REVENUE' && t.type !== 'EXPENSE') continue;
    const row = months.get(t.month) ?? {
      revenue: 0, expenses: emptyGroups(), totalExpenses: 0, operatingIncome: 0, netIncome: 0, byAccount: [],
    };
    if (t.type === 'REVENUE') {
      row.revenue += t.creditCents - t.debitCents;
    } else {
      const group = expenseGroupOf(t.code);
      const amount = t.debitCents - t.creditCents;
      if (group) {
        row.expenses[group] += amount;
        row.byAccount.push({ code: t.code, name: t.name, group, amountCents: amount });
      }
      row.totalExpenses += amount;
    }
    months.set(t.month, row);
  }
  for (const row of months.values()) {
    row.operatingIncome = row.revenue - (row.totalExpenses - row.expenses.interest);
    row.netIncome = row.revenue - row.totalExpenses;
  }
  return months;
}

