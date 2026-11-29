import { parseMoney } from '@ember/shared';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, endOfDayMs, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { accountBalances } from './ledger';
import { postEntry } from './posting';

/**
 * Simplified bank reconciliation for cash accounts. Bank lines are imported,
 * matched one-to-one to posted journal lines on the same account, and a
 * reconciliation proves: statement balance ± outstanding book items = book balance.
 */

/** A book line can match a bank line dated up to 10 days later (checks clear slowly) or 3 days earlier. */
const CLEARING_LAG_DAYS = 10;
const EARLY_DAYS = 3;

async function cashAccount(companyId: string, id: string) {
  const a = await prisma.ledgerAccount.findFirst({ where: { id, companyId } });
  if (!a || a.subtype !== 'CASH') throw AppError.notFound('Cash account not found');
  return a;
}

/** The bank feed's first date: earlier book activity forms the reconciled opening balance. */
async function feedStart(cashAccountId: string): Promise<string | null> {
  const first = await prisma.bankTransaction.findFirst({ where: { cashAccountId }, orderBy: { date: 'asc' } });
  return first ? toIsoDay(first.date) : null;
}

export async function listBankAccounts(ctx: AccountingContext) {
  const accounts = await prisma.ledgerAccount.findMany({ where: { companyId: ctx.companyId, subtype: 'CASH' }, orderBy: { code: 'asc' } });
  const balances = await accountBalances(ctx.companyId, ctx.businessDate);
  return Promise.all(
    accounts.map(async (a) => {
      const [unmatched, lastRec, openRec] = await Promise.all([
        prisma.bankTransaction.count({ where: { cashAccountId: a.id, status: 'UNMATCHED' } }),
        prisma.bankReconciliation.findFirst({ where: { cashAccountId: a.id, status: 'COMPLETED' }, orderBy: { statementDate: 'desc' } }),
        prisma.bankReconciliation.findFirst({ where: { cashAccountId: a.id, status: 'IN_PROGRESS' }, orderBy: { statementDate: 'desc' } }),
      ]);
      return {
        id: a.id, code: a.code, name: a.name, bookBalanceCents: balances.get(a.code) ?? 0, unmatchedCount: unmatched,
        lastReconciled: lastRec ? { id: lastRec.id, statementDate: toIsoDay(lastRec.statementDate) } : null,
        inProgress: openRec ? { id: openRec.id, statementDate: toIsoDay(openRec.statementDate) } : null,
      };
    }),
  );
}

export async function listBankTransactions(companyId: string, cashAccountId: string, filter: { status?: string; from?: string; to?: string }) {
  await cashAccount(companyId, cashAccountId);
  const rows = await prisma.bankTransaction.findMany({
    where: {
      cashAccountId,
      ...(filter.status && { status: filter.status }),
      ...((filter.from || filter.to) && { date: { ...(filter.from && { gte: fromIsoDay(filter.from) }), ...(filter.to && { lte: new Date(endOfDayMs(filter.to)) }) } }),
    },
    include: { matchedLine: { include: { entry: true } } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map((t) => ({
    id: t.id, date: toIsoDay(t.date), description: t.description, amountCents: t.amountCents, reference: t.reference,
    status: t.status, importBatch: t.importBatch,
    match: t.matchedLine
      ? { lineId: t.matchedLine.id, entryId: t.matchedLine.entryId, number: `JE-${String(t.matchedLine.entry.entryNumber).padStart(5, '0')}`, date: toIsoDay(t.matchedLine.entry.date), memo: t.matchedLine.entry.memo }
      : null,
  }));
}

/** Posted book lines on the account that have not been matched to a bank line. */
export async function unclearedBookLines(companyId: string, cashAccountId: string, through: string) {
  const start = await feedStart(cashAccountId);
  const lines = await prisma.journalLine.findMany({
    where: {
      accountId: cashAccountId,
      bankMatch: null,
      entry: { companyId, status: 'POSTED', date: { ...(start && { gte: fromIsoDay(start) }), lte: new Date(endOfDayMs(through)) } },
    },
    include: { entry: true },
    orderBy: { entry: { date: 'asc' } },
  });
  return lines.map((l) => ({
    lineId: l.id, entryId: l.entryId, number: `JE-${String(l.entry.entryNumber).padStart(5, '0')}`, date: toIsoDay(l.entry.date),
    memo: l.memo ?? l.entry.memo, amountCents: l.debitCents - l.creditCents,
  }));
}

// ── Import ────────────────────────────────────────────────────────────────

function parseDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
  throw new Error(`unrecognized date "${raw}"`);
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** CSV with columns: date, description, amount[, reference]. Deposits positive, withdrawals negative. */
export function parseStatementCsv(csv: string) {
  const rows: Array<{ date: string; description: string; amountCents: number; reference: string | null }> = [];
  const errors: Array<{ line: number; message: string }> = [];
  csv.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const cols = splitCsvLine(raw);
    if (i === 0 && /date/i.test(cols[0] ?? '')) return; // header
    try {
      if (cols.length < 3) throw new Error('expected date, description, amount');
      rows.push({ date: parseDate(cols[0]!), description: cols[1]!, amountCents: parseMoney(cols[2]!), reference: cols[3] || null });
    } catch (e) {
      errors.push({ line: i + 1, message: e instanceof Error ? e.message : 'invalid row' });
    }
  });
  return { rows, errors };
}

export async function importStatement(ctx: AccountingContext, cashAccountId: string, csv: string) {
  await cashAccount(ctx.companyId, cashAccountId);
  const { rows, errors } = parseStatementCsv(csv);
  if (errors.length) throw AppError.badRequest('Some statement rows could not be read', errors);
  if (rows.length === 0) throw AppError.badRequest('No transactions found in the file');

  const batch = `import-${randomUUID().slice(0, 8)}`;
  let created = 0;
  let duplicates = 0;
  for (const r of rows) {
    const dup = await prisma.bankTransaction.findFirst({
      where: { cashAccountId, date: fromIsoDay(r.date), amountCents: r.amountCents, description: r.description },
    });
    if (dup) {
      duplicates++;
      continue;
    }
    await prisma.bankTransaction.create({
      data: { companyId: ctx.companyId, cashAccountId, date: fromIsoDay(r.date), description: r.description, amountCents: r.amountCents, reference: r.reference, importBatch: batch },
    });
    created++;
  }
  const matched = await autoMatch(ctx, cashAccountId);
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'BankTransaction', entityId: batch, summary: `Imported ${created} bank transactions (${matched} auto-matched)` });
  return { batch, created, duplicates, autoMatched: matched };
}

// ── Matching ──────────────────────────────────────────────────────────────

/** Candidate book lines: same signed amount, inside the clearing window, not yet matched. */
export async function matchSuggestions(companyId: string, txnId: string) {
  const t = await prisma.bankTransaction.findFirst({ where: { id: txnId, companyId } });
  if (!t) throw AppError.notFound('Bank transaction not found');
  const day = toIsoDay(t.date);
  const lines = await prisma.journalLine.findMany({
    where: {
      accountId: t.cashAccountId,
      bankMatch: null,
      ...(t.amountCents >= 0 ? { debitCents: t.amountCents } : { creditCents: -t.amountCents }),
      entry: { companyId, status: 'POSTED', date: { gte: fromIsoDay(addDays(day, -CLEARING_LAG_DAYS)), lte: new Date(endOfDayMs(addDays(day, EARLY_DAYS))) } },
    },
    include: { entry: true },
  });
  return lines
    .map((l) => ({
      lineId: l.id, entryId: l.entryId, number: `JE-${String(l.entry.entryNumber).padStart(5, '0')}`,
      date: toIsoDay(l.entry.date), memo: l.memo ?? l.entry.memo, amountCents: l.debitCents - l.creditCents,
      daysApart: Math.abs(daysBetween(toIsoDay(l.entry.date), day)),
    }))
    .sort((a, b) => a.daysApart - b.daysApart);
}

/** Matches every unmatched bank line that has exactly one candidate; ambiguous ones are left for review. */
export async function autoMatch(ctx: AccountingContext, cashAccountId: string) {
  const pending = await prisma.bankTransaction.findMany({ where: { cashAccountId, status: 'UNMATCHED' }, orderBy: { date: 'asc' } });
  let matched = 0;
  for (const t of pending) {
    const candidates = await matchSuggestions(ctx.companyId, t.id);
    if (candidates.length === 1) {
      await prisma.bankTransaction.update({ where: { id: t.id }, data: { status: 'MATCHED', matchedLineId: candidates[0]!.lineId } });
      matched++;
    }
  }
  return matched;
}

export async function matchTransaction(ctx: AccountingContext, txnId: string, lineId: string) {
  const t = await prisma.bankTransaction.findFirst({ where: { id: txnId, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Bank transaction not found');
  if (t.status === 'MATCHED') throw conflict('Bank transaction is already matched');
  const line = await prisma.journalLine.findFirst({ where: { id: lineId, entry: { companyId: ctx.companyId } }, include: { entry: true, bankMatch: true } });
  if (!line) throw AppError.notFound('Journal line not found');
  if (line.entry.status !== 'POSTED') throw conflict('Only posted entries can be matched');
  if (line.accountId !== t.cashAccountId) throw AppError.badRequest('The journal line is on a different account');
  if (line.bankMatch) throw conflict('That journal line is already matched to another bank transaction');
  if (line.debitCents - line.creditCents !== t.amountCents) throw AppError.badRequest('Amounts must match exactly');
  return prisma.bankTransaction.update({ where: { id: txnId }, data: { status: 'MATCHED', matchedLineId: lineId } });
}

export async function unmatchTransaction(ctx: AccountingContext, txnId: string) {
  const t = await prisma.bankTransaction.findFirst({ where: { id: txnId, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Bank transaction not found');
  await assertNotLocked(t.cashAccountId, toIsoDay(t.date));
  return prisma.bankTransaction.update({ where: { id: txnId }, data: { status: 'UNMATCHED', matchedLineId: null } });
}

export async function ignoreTransaction(ctx: AccountingContext, txnId: string, ignore: boolean) {
  const t = await prisma.bankTransaction.findFirst({ where: { id: txnId, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Bank transaction not found');
  if (t.status === 'MATCHED') throw conflict('Unmatch the transaction first');
  return prisma.bankTransaction.update({ where: { id: txnId }, data: { status: ignore ? 'IGNORED' : 'UNMATCHED' } });
}

/** Books a bank-only item (fee, chargeback, interest) against an offset account and matches it. */
export async function createEntryFromBank(ctx: AccountingContext, txnId: string, input: { accountId: string; memo?: string }) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.bankTransaction.findFirst({ where: { id: txnId, companyId: ctx.companyId } });
    if (!t) throw AppError.notFound('Bank transaction not found');
    if (t.status !== 'UNMATCHED') throw conflict('Only unmatched bank transactions can be booked');
    const offset = await tx.ledgerAccount.findFirst({ where: { id: input.accountId, companyId: ctx.companyId } });
    if (!offset || offset.subtype === 'CASH') throw AppError.badRequest('Choose a non-cash offset account');
    const amount = Math.abs(t.amountCents);
    const deposit = t.amountCents > 0;
    const entry = await postEntry(tx, ctx, {
      date: toIsoDay(t.date), memo: input.memo || `Bank: ${t.description}`, reference: t.reference ?? 'BANK', source: 'ADJUSTMENT',
      lines: [
        { accountId: t.cashAccountId, debitCents: deposit ? amount : 0, creditCents: deposit ? 0 : amount },
        { accountId: offset.id, debitCents: deposit ? 0 : amount, creditCents: deposit ? amount : 0 },
      ],
    });
    const cashLine = entry.lines.find((l) => l.accountId === t.cashAccountId)!;
    await tx.bankTransaction.update({ where: { id: txnId }, data: { status: 'MATCHED', matchedLineId: cashLine.id } });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'JournalEntry', entityId: entry.id, summary: `Booked bank item: ${t.description}` });
    return entry;
  });
}

// ── Reconciliations ───────────────────────────────────────────────────────

async function assertNotLocked(cashAccountId: string, day: string) {
  const done = await prisma.bankReconciliation.findFirst({ where: { cashAccountId, status: 'COMPLETED', statementDate: { gte: fromIsoDay(day) } } });
  if (done) throw conflict(`Transactions through ${toIsoDay(done.statementDate)} are reconciled and locked`);
}

export async function listReconciliations(companyId: string, cashAccountId?: string) {
  const recs = await prisma.bankReconciliation.findMany({
    where: { companyId, ...(cashAccountId && { cashAccountId }) },
    include: { cashAccount: true },
    orderBy: { statementDate: 'desc' },
  });
  return recs.map((r) => ({
    id: r.id, account: { id: r.cashAccountId, code: r.cashAccount.code, name: r.cashAccount.name },
    statementDate: toIsoDay(r.statementDate), statementBalanceCents: r.statementBalanceCents, status: r.status,
    completedAt: r.completedAt ? toIsoDay(r.completedAt) : null,
  }));
}

export async function startReconciliation(ctx: AccountingContext, input: { cashAccountId: string; statementDate: string; statementBalanceCents: number }) {
  await cashAccount(ctx.companyId, input.cashAccountId);
  if (!Number.isSafeInteger(input.statementBalanceCents)) throw AppError.badRequest('Statement balance must be whole cents');
  const open = await prisma.bankReconciliation.findFirst({ where: { cashAccountId: input.cashAccountId, status: 'IN_PROGRESS' } });
  if (open) throw conflict(`Finish the reconciliation for ${toIsoDay(open.statementDate)} first`);
  return prisma.bankReconciliation.create({
    data: { companyId: ctx.companyId, cashAccountId: input.cashAccountId, statementDate: fromIsoDay(input.statementDate), statementBalanceCents: input.statementBalanceCents },
  });
}

/**
 * Statement balance + deposits in transit − outstanding payments should equal
 * the book balance. Unmatched bank lines are items missing from the books.
 */
export async function reconciliationSummary(companyId: string, id: string) {
  const r = await prisma.bankReconciliation.findFirst({ where: { id, companyId }, include: { cashAccount: true } });
  if (!r) throw AppError.notFound('Reconciliation not found');
  const day = toIsoDay(r.statementDate);
  const [balances, bookLines, bankLines] = await Promise.all([
    accountBalances(companyId, day),
    prisma.journalLine.findMany({
      where: { accountId: r.cashAccountId, entry: { companyId, status: 'POSTED', date: { lte: new Date(endOfDayMs(day)) } } },
      include: { entry: true, bankMatch: true },
    }),
    prisma.bankTransaction.findMany({ where: { cashAccountId: r.cashAccountId, date: { lte: new Date(endOfDayMs(day)) } }, include: { matchedLine: { include: { entry: true } } } }),
  ]);
  const start = await feedStart(r.cashAccountId);
  const book = balances.get(r.cashAccount.code) ?? 0;

  // A book line is outstanding if it is in the feed window and has not cleared on or before the statement date.
  const outstanding = bookLines
    .filter((l) => start && toIsoDay(l.entry.date) >= start)
    .filter((l) => !l.bankMatch || toIsoDay(l.bankMatch.date) > day)
    .map((l) => ({ lineId: l.id, entryId: l.entryId, number: `JE-${String(l.entry.entryNumber).padStart(5, '0')}`, date: toIsoDay(l.entry.date), memo: l.memo ?? l.entry.memo, amountCents: l.debitCents - l.creditCents }));
  const depositsInTransit = outstanding.filter((o) => o.amountCents > 0);
  const outstandingPayments = outstanding.filter((o) => o.amountCents < 0);
  const unrecorded = bankLines.filter((t) => t.status === 'UNMATCHED').map((t) => ({ id: t.id, date: toIsoDay(t.date), description: t.description, amountCents: t.amountCents }));

  const adjustedBank = r.statementBalanceCents + outstanding.reduce((s, o) => s + o.amountCents, 0);
  const difference = adjustedBank - book;
  return {
    id: r.id, status: r.status, statementDate: day, completedAt: r.completedAt ? toIsoDay(r.completedAt) : null,
    account: { id: r.cashAccountId, code: r.cashAccount.code, name: r.cashAccount.name },
    statementBalanceCents: r.statementBalanceCents,
    depositsInTransit, outstandingPayments,
    depositsInTransitCents: depositsInTransit.reduce((s, o) => s + o.amountCents, 0),
    outstandingPaymentsCents: outstandingPayments.reduce((s, o) => s + o.amountCents, 0),
    adjustedBankBalanceCents: adjustedBank,
    bookBalanceCents: book,
    unrecordedBankItems: unrecorded,
    differenceCents: difference,
    clearedCount: bankLines.filter((t) => t.status === 'MATCHED').length,
    canComplete: r.status === 'IN_PROGRESS' && difference === 0 && unrecorded.length === 0,
  };
}

export async function completeReconciliation(ctx: AccountingContext, id: string) {
  const summary = await reconciliationSummary(ctx.companyId, id);
  if (summary.status === 'COMPLETED') throw conflict('Reconciliation is already completed');
  if (summary.unrecordedBankItems.length) throw conflict(`Record or ignore ${summary.unrecordedBankItems.length} unmatched bank item(s) first`);
  if (summary.differenceCents !== 0) throw conflict(`The reconciliation is out by ${(summary.differenceCents / 100).toFixed(2)}`);
  const r = await prisma.bankReconciliation.update({ where: { id }, data: { status: 'COMPLETED', completedAt: new Date() } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'BankReconciliation', entityId: id, summary: `Completed bank reconciliation through ${summary.statementDate}` });
  return r;
}
