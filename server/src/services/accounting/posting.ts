import type { JournalSource } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { fromIsoDay, monthOf, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from './context';

/**
 * The double-entry engine. Every journal entry in the system is created and
 * posted through here, so the invariants below hold for all of them:
 *  - amounts are non-negative integer cents, one side per line
 *  - a posted entry has ≥ 2 lines and total debits = total credits
 *  - posting requires active accounts and an OPEN accounting period
 *  - posted entries are never edited or deleted; they are reversed
 */

export interface LineInput {
  accountId: string;
  debitCents: number;
  creditCents: number;
  memo?: string | null;
  vendorId?: string | null;
  employeeId?: string | null;
}

export interface EntryInput {
  date: string; // YYYY-MM-DD
  memo: string;
  reference?: string | null;
  source?: JournalSource;
  lines: LineInput[];
}

export const formatEntryNumber = (n: number) => `JE-${String(n).padStart(5, '0')}`;

export function totals(lines: Array<Pick<LineInput, 'debitCents' | 'creditCents'>>) {
  let debits = 0;
  let credits = 0;
  for (const l of lines) {
    debits += l.debitCents;
    credits += l.creditCents;
  }
  return { debits, credits, difference: debits - credits };
}

/** Structural checks that apply to drafts and posted entries alike. */
function validateLineShapes(lines: LineInput[]) {
  lines.forEach((l, i) => {
    for (const [k, v] of [['debit', l.debitCents], ['credit', l.creditCents]] as const) {
      if (!Number.isSafeInteger(v) || v < 0) throw AppError.badRequest(`Line ${i + 1}: ${k} must be a non-negative whole number of cents`);
    }
    if (l.debitCents > 0 && l.creditCents > 0) throw AppError.badRequest(`Line ${i + 1}: enter a debit or a credit, not both`);
  });
}

/** Rules that must hold for an entry to be posted. Throws 400/409 with the reason. */
async function validateForPosting(db: Db, companyId: string, entry: { date: string; lines: LineInput[] }) {
  validateLineShapes(entry.lines);
  const meaningful = entry.lines.filter((l) => l.debitCents > 0 || l.creditCents > 0);
  if (meaningful.length < 2) throw AppError.badRequest('A journal entry needs at least two lines with amounts');
  const { debits, credits } = totals(meaningful);
  if (debits !== credits) {
    throw AppError.badRequest('Entry is out of balance: total debits must equal total credits', { debits, credits, difference: debits - credits });
  }
  const accountIds = [...new Set(meaningful.map((l) => l.accountId))];
  const accounts = await db.ledgerAccount.findMany({ where: { id: { in: accountIds }, companyId } });
  if (accounts.length !== accountIds.length) throw AppError.badRequest('One or more accounts do not exist');
  const inactive = accounts.filter((a) => !a.isActive);
  if (inactive.length) throw conflict(`Cannot post to inactive account ${inactive.map((a) => `${a.code} ${a.name}`).join(', ')}`);
  await assertPeriodOpen(db, companyId, entry.date);
  return meaningful;
}

/** The period for a date must be OPEN. Future months are created on demand. */
export async function assertPeriodOpen(db: Db, companyId: string, day: string) {
  const month = monthOf(day);
  const period = await db.accountingPeriod.findUnique({ where: { companyId_month: { companyId, month } } });
  if (!period) {
    await db.accountingPeriod.create({ data: { companyId, month, status: 'OPEN' } });
    return;
  }
  if (period.status !== 'OPEN') {
    throw conflict(`The ${month} accounting period is ${period.status.toLowerCase()}. Reopen it or post to an open period.`);
  }
}

async function nextEntryNumber(db: Db, companyId: string): Promise<number> {
  const last = await db.journalEntry.aggregate({ where: { companyId }, _max: { entryNumber: true } });
  return (last._max.entryNumber ?? 0) + 1;
}

const lineData = (l: LineInput) => ({
  accountId: l.accountId,
  debitCents: l.debitCents,
  creditCents: l.creditCents,
  memo: l.memo ?? null,
  vendorId: l.vendorId ?? null,
  employeeId: l.employeeId ?? null,
});

async function createEntry(db: Db, ctx: AccountingContext, input: EntryInput, status: 'DRAFT' | 'POSTED', reversalOfId?: string) {
  const entryNumber = await nextEntryNumber(db, ctx.companyId);
  return db.journalEntry.create({
    data: {
      companyId: ctx.companyId,
      entryNumber,
      date: fromIsoDay(input.date),
      memo: input.memo,
      reference: input.reference ?? null,
      source: input.source ?? 'MANUAL',
      status,
      createdById: ctx.userId,
      ...(status === 'POSTED' && { postedAt: new Date(), postedById: ctx.userId }),
      reversalOfId: reversalOfId ?? null,
      lines: { create: input.lines.map(lineData) },
    },
    include: { lines: true },
  });
}

// ── Drafts ────────────────────────────────────────────────────────────────

export async function createDraft(ctx: AccountingContext, input: EntryInput) {
  validateLineShapes(input.lines);
  return prisma.$transaction(async (tx) => {
    const entry = await createEntry(tx, ctx, input, 'DRAFT');
    await audit(tx, ctx, { action: 'CREATE', entityType: 'JournalEntry', entityId: entry.id, summary: `Draft ${formatEntryNumber(entry.entryNumber)} created` });
    return entry;
  });
}

async function loadOwned(db: Db, companyId: string, id: string) {
  const entry = await db.journalEntry.findFirst({ where: { id, companyId }, include: { lines: true } });
  if (!entry) throw AppError.notFound('Journal entry not found');
  return entry;
}

export async function updateDraft(ctx: AccountingContext, id: string, input: EntryInput) {
  validateLineShapes(input.lines);
  return prisma.$transaction(async (tx) => {
    const entry = await loadOwned(tx, ctx.companyId, id);
    if (entry.status !== 'DRAFT') throw conflict('Posted entries cannot be edited. Reverse it or create a correction instead.');
    await tx.journalLine.deleteMany({ where: { entryId: id } });
    const updated = await tx.journalEntry.update({
      where: { id },
      data: {
        date: fromIsoDay(input.date), memo: input.memo, reference: input.reference ?? null,
        lines: { create: input.lines.map(lineData) },
      },
      include: { lines: true },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'JournalEntry', entityId: id, summary: `Draft ${formatEntryNumber(entry.entryNumber)} edited` });
    return updated;
  });
}

export async function deleteDraft(ctx: AccountingContext, id: string) {
  await prisma.$transaction(async (tx) => {
    const entry = await loadOwned(tx, ctx.companyId, id);
    if (entry.status !== 'DRAFT') throw conflict('Posted entries cannot be deleted. Reverse it instead.');
    await tx.journalEntry.delete({ where: { id } });
    await audit(tx, ctx, { action: 'DELETE', entityType: 'JournalEntry', entityId: id, summary: `Draft ${formatEntryNumber(entry.entryNumber)} deleted` });
  });
}

// ── Posting ───────────────────────────────────────────────────────────────

export async function postDraft(ctx: AccountingContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const entry = await loadOwned(tx, ctx.companyId, id);
    if (entry.status !== 'DRAFT') throw conflict('Entry is already posted');
    await validateForPosting(tx, ctx.companyId, { date: toIsoDay(entry.date), lines: entry.lines });
    // Blank lines left in the editor carry no information once posted.
    await tx.journalLine.deleteMany({ where: { entryId: id, debitCents: 0, creditCents: 0 } });
    const posted = await tx.journalEntry.update({
      where: { id },
      data: { status: 'POSTED', postedAt: new Date(), postedById: ctx.userId },
      include: { lines: true },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'JournalEntry', entityId: id, summary: `Posted ${formatEntryNumber(entry.entryNumber)}` });
    return posted;
  });
}

/**
 * Creates and posts an entry in one step. Used by sub-ledgers (bills,
 * invoices, payments, depreciation, bank adjustments) inside their own transaction.
 */
export async function postEntry(db: Db, ctx: AccountingContext, input: EntryInput) {
  await validateForPosting(db, ctx.companyId, input);
  const meaningful = input.lines.filter((l) => l.debitCents > 0 || l.creditCents > 0);
  return createEntry(db, ctx, { ...input, lines: meaningful }, 'POSTED');
}

// ── Reversal & correction ─────────────────────────────────────────────────

/** Entries generated by a sub-ledger must be undone through that record (void the bill, etc.). */
async function sourceDocument(db: Db, entryId: string): Promise<string | null> {
  const [bill, billPayment, invoice, invoicePayment, payroll, sales, loan, stock] = await Promise.all([
    db.vendorBill.findFirst({ where: { accrualEntryId: entryId }, select: { billNumber: true } }),
    db.vendorPayment.findFirst({ where: { entryId }, select: { id: true } }),
    db.customerInvoice.findFirst({ where: { accrualEntryId: entryId }, select: { invoiceNumber: true } }),
    db.customerPayment.findFirst({ where: { entryId }, select: { id: true } }),
    db.payrollRun.findFirst({ where: { entryId }, select: { id: true } }),
    db.dailySales.findFirst({ where: { entryId }, select: { id: true } }),
    db.loanPayment.findFirst({ where: { entryId }, select: { id: true } }),
    db.inventoryTransaction.findFirst({ where: { journalEntryId: entryId }, select: { number: true } }),
  ]);
  if (bill) return `vendor bill ${bill.billNumber}`;
  if (billPayment) return 'a vendor bill payment';
  if (invoice) return `customer invoice ${invoice.invoiceNumber}`;
  if (invoicePayment) return 'a customer payment';
  if (payroll) return 'a payroll run';
  if (sales) return 'a daily sales report';
  if (loan) return 'a loan payment';
  if (stock) return `inventory transaction ${stock.number} (record an offsetting stock adjustment instead)`;
  return null;
}

/** Posts the mirror image of a posted entry, dated in an open period, and links the two. */
export async function reverseEntry(
  db: Db, ctx: AccountingContext, id: string,
  options: { date?: string; memo?: string; allowSourceDocuments?: boolean } = {},
) {
  const entry = await db.journalEntry.findFirst({ where: { id, companyId: ctx.companyId }, include: { lines: true, reversedBy: true } });
  if (!entry) throw AppError.notFound('Journal entry not found');
  if (entry.status !== 'POSTED') throw conflict('Only posted entries can be reversed. Delete the draft instead.');
  if (entry.reversedBy) throw conflict(`Already reversed by ${formatEntryNumber(entry.reversedBy.entryNumber)}`);
  if (entry.reversalOfId) throw conflict('This entry is itself a reversal and cannot be reversed again');
  if (!options.allowSourceDocuments) {
    const source = await sourceDocument(db, id);
    if (source) throw conflict(`This entry was generated by ${source}. Make the change on that record instead.`);
  }

  const date = options.date ?? ctx.businessDate;
  const reversal = await (async () => {
    const input: EntryInput = {
      date,
      memo: options.memo ?? `Reversal of ${formatEntryNumber(entry.entryNumber)}: ${entry.memo}`,
      reference: `REV-${formatEntryNumber(entry.entryNumber)}`,
      source: 'REVERSAL',
      lines: entry.lines.map((l) => ({
        accountId: l.accountId, debitCents: l.creditCents, creditCents: l.debitCents,
        memo: l.memo, vendorId: l.vendorId, employeeId: l.employeeId,
      })),
    };
    await validateForPosting(db, ctx.companyId, input);
    return createEntry(db, ctx, input, 'POSTED', entry.id);
  })();
  await audit(db, ctx, {
    action: 'CREATE', entityType: 'JournalEntry', entityId: reversal.id,
    summary: `${formatEntryNumber(reversal.entryNumber)} reverses ${formatEntryNumber(entry.entryNumber)}`,
  });
  // A reversed depreciation run frees those months to be posted again.
  await db.assetDepreciation.deleteMany({ where: { journalEntryId: id } });
  return reversal;
}

export function reverse(ctx: AccountingContext, id: string, options: { date?: string; memo?: string }) {
  return prisma.$transaction((tx) => reverseEntry(tx, ctx, id, options));
}

/** Reverse-and-re-enter: posts a reversal and opens a draft copy of the original for editing. */
export async function correct(ctx: AccountingContext, id: string, options: { date?: string }) {
  return prisma.$transaction(async (tx) => {
    const reversal = await reverseEntry(tx, ctx, id, { date: options.date });
    const original = await tx.journalEntry.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    const draft = await createEntry(tx, ctx, {
      date: options.date ?? ctx.businessDate,
      memo: `Correction of ${formatEntryNumber(original.entryNumber)}: ${original.memo}`,
      reference: original.reference,
      source: 'MANUAL',
      lines: original.lines.map((l) => ({
        accountId: l.accountId, debitCents: l.debitCents, creditCents: l.creditCents,
        memo: l.memo, vendorId: l.vendorId, employeeId: l.employeeId,
      })),
    }, 'DRAFT');
    return { reversal, draft };
  });
}
