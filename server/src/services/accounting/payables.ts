import type { PaymentMethod } from '@ember/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { formatEntryNumber, postEntry, reverseEntry } from './posting';
import { ensureMatched, rematchBill } from '../procurement/matching';
import { costAdjustmentsForBill, reverseBillAdjustments } from '../inventory/stock';

export const TERMS_DAYS: Record<string, number> = { DUE_ON_RECEIPT: 0, COD: 0, AUTOPAY: 12, NET_7: 7, NET_15: 15, NET_30: 30, NET_45: 45 };
export const OPEN_BILL_STATUSES = ['OPEN', 'PARTIAL'];

export interface BillLineInput {
  accountId: string;
  description: string;
  amountCents: number;
}

export interface BillInput {
  vendorId: string;
  billNumber: string;
  issueDate: string;
  dueDate?: string | null;
  description: string;
  memo?: string | null;
  lines: BillLineInput[];
}

export interface PaymentInput {
  date: string;
  amountCents: number;
  method: PaymentMethod;
  reference?: string | null;
  fromAccountId?: string | null;
}

type BillWithRelations = Prisma.VendorBillGetPayload<{ include: { vendor: true; lines: { include: { account: true } }; payments: true } }>;

/** Computed view of a bill: balance, overdue status and days past due as of the business date. */
export function billView(b: BillWithRelations | Prisma.VendorBillGetPayload<{ include: { vendor: true } }>, today: string) {
  const balance = b.amountCents - b.paidCents;
  const due = toIsoDay(b.dueDate);
  const open = OPEN_BILL_STATUSES.includes(b.status);
  const daysPastDue = open ? Math.max(0, daysBetween(due, today)) : 0;
  return {
    id: b.id,
    billNumber: b.billNumber,
    vendor: { id: b.vendor.id, name: b.vendor.name, paymentTerms: b.vendor.paymentTerms },
    description: b.description,
    memo: b.memo,
    issueDate: toIsoDay(b.issueDate),
    dueDate: due,
    amountCents: b.amountCents,
    paidCents: b.paidCents,
    balanceCents: balance,
    status: b.status,
    isOverdue: open && due < today,
    daysPastDue,
    paidOn: b.paidOn ? toIsoDay(b.paidOn) : null,
    approvedAt: b.approvedAt?.toISOString() ?? null,
  };
}

export async function validateLines(companyId: string, lines: BillLineInput[]) {
  if (lines.length === 0) throw AppError.badRequest('A bill needs at least one line item');
  lines.forEach((l, i) => {
    if (!Number.isSafeInteger(l.amountCents) || l.amountCents <= 0) throw AppError.badRequest(`Line ${i + 1}: amount must be a positive whole number of cents`);
  });
  const accounts = await prisma.ledgerAccount.findMany({ where: { companyId, id: { in: lines.map((l) => l.accountId) } } });
  const byId = new Map(accounts.map((a) => [a.id, a]));
  lines.forEach((l, i) => {
    const a = byId.get(l.accountId);
    if (!a) throw AppError.badRequest(`Line ${i + 1}: account not found`);
    if (!a.isActive) throw conflict(`Line ${i + 1}: ${a.code} ${a.name} is inactive`);
    if (!(a.type === 'EXPENSE' || (a.type === 'ASSET' && !['CASH', 'RECEIVABLE'].includes(a.subtype ?? '')))) {
      throw AppError.badRequest(`Line ${i + 1}: bills post to expense, inventory, prepaid or fixed-asset accounts`);
    }
  });
}

export async function listVendorOptions(companyId: string) {
  return prisma.vendor.findMany({ where: { companyId }, select: { id: true, name: true, paymentTerms: true, status: true }, orderBy: { name: 'asc' } });
}

export async function listBills(companyId: string, today: string, filter: { status?: string; vendorId?: string; overdue?: boolean; q?: string }) {
  const bills = await prisma.vendorBill.findMany({
    where: {
      companyId,
      ...(filter.status === 'UNPAID' ? { status: { in: OPEN_BILL_STATUSES } } : filter.status ? { status: filter.status } : {}),
      ...(filter.vendorId && { vendorId: filter.vendorId }),
      ...(filter.overdue && { status: { in: OPEN_BILL_STATUSES }, dueDate: { lt: fromIsoDay(today) } }),
      ...(filter.q && { OR: [{ billNumber: { contains: filter.q } }, { description: { contains: filter.q } }, { vendor: { name: { contains: filter.q } } }] }),
    },
    include: { vendor: true },
    orderBy: [{ issueDate: 'desc' }, { billNumber: 'desc' }],
    take: 500,
  });
  return bills.map((b) => billView(b, today));
}

export async function getBill(companyId: string, id: string, today: string) {
  const b = await prisma.vendorBill.findFirst({
    where: { id, companyId },
    include: { vendor: true, lines: { include: { account: true }, orderBy: { position: 'asc' } }, payments: { orderBy: { date: 'asc' } }, approvedBy: true, purchaseOrder: true, matchIssues: { where: { resolution: 'OPEN' } } },
  });
  if (!b) throw AppError.notFound('Bill not found');
  const entryIds = [b.accrualEntryId, ...b.payments.map((p) => p.entryId)].filter(Boolean) as string[];
  // Include reversals (e.g. from voiding) alongside the bill's own entries.
  const entries = await prisma.journalEntry.findMany({
    where: { OR: [{ id: { in: entryIds } }, { reversalOfId: { in: entryIds } }] },
    orderBy: { entryNumber: 'asc' },
  });
  return {
    ...billView(b, today),
    approvedBy: b.approvedBy ? `${b.approvedBy.firstName} ${b.approvedBy.lastName}` : null,
    matchStatus: b.matchStatus,
    openMatchIssues: b.matchIssues.map((i) => ({ type: i.type, message: i.message })),
    purchaseOrder: b.purchaseOrder ? { id: b.purchaseOrder.id, poNumber: b.purchaseOrder.poNumber } : null,
    lines: b.lines.map((l) => ({ id: l.id, accountId: l.accountId, accountCode: l.account.code, accountName: l.account.name, description: l.description, amountCents: l.amountCents })),
    payments: b.payments.map((p) => ({ id: p.id, date: toIsoDay(p.date), amountCents: p.amountCents, method: p.method, reference: p.reference, entryId: p.entryId })),
    entries: entries
      .map((e) => ({ id: e.id, number: formatEntryNumber(e.entryNumber), date: toIsoDay(e.date), memo: e.memo })),
  };
}

export async function createBill(ctx: AccountingContext, input: BillInput) {
  await validateLines(ctx.companyId, input.lines);
  const vendor = await prisma.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } });
  if (!vendor) throw AppError.badRequest('Vendor not found');
  // A repeated invoice number is not rejected here: the three-way match flags it as a DUPLICATE and blocks approval.
  const dueDate = input.dueDate ?? addDays(input.issueDate, TERMS_DAYS[vendor.paymentTerms] ?? 30);
  if (dueDate < input.issueDate) throw AppError.badRequest('Due date cannot be before the invoice date');
  const total = input.lines.reduce((s, l) => s + l.amountCents, 0);

  const bill = await prisma.vendorBill.create({
    data: {
      companyId: ctx.companyId, vendorId: vendor.id, billNumber: input.billNumber, description: input.description,
      memo: input.memo ?? null, issueDate: fromIsoDay(input.issueDate), dueDate: fromIsoDay(dueDate),
      amountCents: total, status: 'DRAFT', expenseAccountId: input.lines[0]!.accountId,
      lines: { create: input.lines.map((l, i) => ({ ...l, position: i })) },
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'VendorBill', entityId: bill.id, summary: `Entered ${vendor.name} invoice ${bill.billNumber}` });
  await rematchBill(prisma, bill.id, { today: ctx.businessDate });
  return bill;
}

export async function updateBill(ctx: AccountingContext, id: string, input: BillInput) {
  const bill = await prisma.vendorBill.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!bill) throw AppError.notFound('Bill not found');
  if (bill.status !== 'DRAFT') throw conflict('Approved bills cannot be edited. Void it and enter a corrected bill.');
  if (bill.purchaseOrderId) throw conflict('This invoice is matched to a purchase order. Edit it in Procurement › Invoices.');
  await validateLines(ctx.companyId, input.lines);
  const total = input.lines.reduce((s, l) => s + l.amountCents, 0);
  return prisma.$transaction(async (tx) => {
    await tx.vendorBillLine.deleteMany({ where: { billId: id } });
    const updated = await tx.vendorBill.update({
      where: { id },
      data: {
        vendorId: input.vendorId, billNumber: input.billNumber, description: input.description, memo: input.memo ?? null,
        issueDate: fromIsoDay(input.issueDate), dueDate: fromIsoDay(input.dueDate ?? toIsoDay(bill.dueDate)),
        amountCents: total, expenseAccountId: input.lines[0]!.accountId,
        lines: { create: input.lines.map((l, i) => ({ ...l, position: i })) },
      },
    });
    await rematchBill(tx, id, { today: ctx.businessDate });
    return updated;
  });
}

export async function deleteBill(ctx: AccountingContext, id: string) {
  const bill = await prisma.vendorBill.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!bill) throw AppError.notFound('Bill not found');
  if (bill.status !== 'DRAFT') throw conflict('Only draft bills can be deleted. Void an approved bill instead.');
  await prisma.vendorBill.delete({ where: { id } });
  await audit(prisma, ctx, { action: 'DELETE', entityType: 'VendorBill', entityId: id, summary: `Deleted draft bill ${bill.billNumber}` });
}

/**
 * Approval recognizes the expense (accrual basis): Dr each line's account,
 * Cr Accounts Payable, dated on the vendor's invoice date.
 */
export async function approveBill(ctx: AccountingContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const bill = await tx.vendorBill.findFirst({ where: { id, companyId: ctx.companyId }, include: { lines: true, vendor: true } });
    if (!bill) throw AppError.notFound('Bill not found');
    if (bill.status !== 'DRAFT') throw conflict(`Bill is already ${bill.status.toLowerCase()}`);
    await ensureMatched(tx, id, ctx.businessDate); // never approve a mismatched invoice
    const ap = await tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '2000' } });
    const entry = await postEntry(tx, ctx, {
      date: toIsoDay(bill.issueDate), memo: `${bill.vendor.name} – ${bill.description}`, reference: bill.billNumber, source: 'BILL',
      lines: [
        ...bill.lines.map((l) => ({ accountId: l.accountId, debitCents: l.amountCents, creditCents: 0, memo: l.description, vendorId: bill.vendorId })),
        { accountId: ap.id, debitCents: 0, creditCents: bill.amountCents, vendorId: bill.vendorId },
      ],
    });
    const updated = await tx.vendorBill.update({
      where: { id }, data: { status: 'OPEN', accrualEntryId: entry.id, approvedAt: new Date(), approvedById: ctx.userId },
    });
    await costAdjustmentsForBill(tx, ctx, id); // billed cost replaces PO cost in stock
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'VendorBill', entityId: id, summary: `Approved ${bill.billNumber}; posted ${formatEntryNumber(entry.entryNumber)}` });
    return updated;
  });
}

export async function resolveCashAccount(db: Prisma.TransactionClient, companyId: string, accountId?: string | null) {
  const account = accountId
    ? await db.ledgerAccount.findFirst({ where: { id: accountId, companyId } })
    : await db.ledgerAccount.findFirst({ where: { companyId, code: '1000' } });
  if (!account || account.subtype !== 'CASH') throw AppError.badRequest('Payments must come from a cash account');
  return account;
}

/** Pays all or part of a bill: Dr Accounts Payable, Cr cash. Overpayment is rejected. */
export async function payBill(ctx: AccountingContext, id: string, input: PaymentInput) {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw AppError.badRequest('Payment amount must be positive');
  return prisma.$transaction(async (tx) => {
    const bill = await tx.vendorBill.findFirst({ where: { id, companyId: ctx.companyId }, include: { vendor: true } });
    if (!bill) throw AppError.notFound('Bill not found');
    if (!OPEN_BILL_STATUSES.includes(bill.status)) throw conflict(bill.status === 'DRAFT' ? 'Approve the bill before paying it' : `Bill is ${bill.status.toLowerCase()}`);
    const balance = bill.amountCents - bill.paidCents;
    if (input.amountCents > balance) throw AppError.badRequest(`Payment exceeds the open balance of ${(balance / 100).toFixed(2)}`);
    if (input.date < toIsoDay(bill.issueDate)) throw AppError.badRequest('Payment date cannot be before the invoice date');

    const [ap, cash] = await Promise.all([
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '2000' } }),
      resolveCashAccount(tx, ctx.companyId, input.fromAccountId),
    ]);
    const entry = await postEntry(tx, ctx, {
      date: input.date, memo: `Payment to ${bill.vendor.name} – ${bill.billNumber}`, reference: input.reference ?? bill.billNumber, source: 'BILL_PAYMENT',
      lines: [
        { accountId: ap.id, debitCents: input.amountCents, creditCents: 0, vendorId: bill.vendorId },
        { accountId: cash.id, debitCents: 0, creditCents: input.amountCents },
      ],
    });
    const payment = await tx.vendorPayment.create({
      data: { billId: id, date: fromIsoDay(input.date), amountCents: input.amountCents, method: input.method, reference: input.reference ?? null, fromAccountId: cash.id, entryId: entry.id },
    });
    const paid = bill.paidCents + input.amountCents;
    await tx.vendorBill.update({
      where: { id },
      data: { paidCents: paid, status: paid === bill.amountCents ? 'PAID' : 'PARTIAL', paidOn: paid === bill.amountCents ? fromIsoDay(input.date) : null, paymentEntryId: entry.id },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'VendorPayment', entityId: payment.id, summary: `Paid ${(input.amountCents / 100).toFixed(2)} on ${bill.billNumber}` });
    return payment;
  });
}

/** Voids an approved, unpaid bill by reversing its accrual. Drafts are simply marked void. */
export async function voidBill(ctx: AccountingContext, id: string, input: { date?: string; reason: string }) {
  return prisma.$transaction(async (tx) => {
    const bill = await tx.vendorBill.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!bill) throw AppError.notFound('Bill not found');
    if (bill.status === 'VOID') throw conflict('Bill is already void');
    if (bill.paidCents > 0) throw conflict('Bills with payments cannot be voided. Record a vendor credit or refund instead.');
    if (bill.accrualEntryId) {
      await reverseEntry(tx, ctx, bill.accrualEntryId, { date: input.date, memo: `Void bill ${bill.billNumber}: ${input.reason}`, allowSourceDocuments: true });
      await reverseBillAdjustments(tx, ctx, id);
    }
    const updated = await tx.vendorBill.update({ where: { id }, data: { status: 'VOID', memo: `Void: ${input.reason}` } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'VendorBill', entityId: id, summary: `Voided ${bill.billNumber}`, changes: { reason: input.reason } });
    return updated;
  });
}

export const AGING_BUCKETS = [
  { key: 'current', label: 'Current', min: -Infinity, max: 0 },
  { key: 'd1_30', label: '1–30 days', min: 1, max: 30 },
  { key: 'd31_60', label: '31–60 days', min: 31, max: 60 },
  { key: 'd61_90', label: '61–90 days', min: 61, max: 90 },
  { key: 'd90p', label: '90+ days', min: 91, max: Infinity },
] as const;
export type AgingKey = (typeof AGING_BUCKETS)[number]['key'];

export function bucketFor(daysPastDue: number): AgingKey {
  return AGING_BUCKETS.find((b) => daysPastDue >= b.min && daysPastDue <= b.max)!.key;
}

const emptyBuckets = (): Record<AgingKey, number> => ({ current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0 });

/** Unpaid bills by vendor and age as of a date (balances reflect payments made on or before that date). */
export async function payablesAging(companyId: string, asOf: string) {
  const end = new Date(`${asOf}T23:59:59.999Z`);
  const bills = await prisma.vendorBill.findMany({
    where: { companyId, status: { in: ['OPEN', 'PARTIAL', 'PAID'] }, issueDate: { lte: end } },
    include: { vendor: true, payments: { where: { date: { lte: end } } } },
  });
  const rows = new Map<string, { vendorId: string; name: string; buckets: Record<AgingKey, number>; totalCents: number }>();
  const totals = emptyBuckets();
  for (const b of bills) {
    const open = b.amountCents - b.payments.reduce((s, p) => s + p.amountCents, 0);
    if (open <= 0) continue;
    const key = bucketFor(daysBetween(toIsoDay(b.dueDate), asOf));
    const row = rows.get(b.vendorId) ?? { vendorId: b.vendorId, name: b.vendor.name, buckets: emptyBuckets(), totalCents: 0 };
    row.buckets[key] += open;
    row.totalCents += open;
    totals[key] += open;
    rows.set(b.vendorId, row);
  }
  const list = [...rows.values()].sort((a, b) => b.totalCents - a.totalCents);
  return { asOf, buckets: AGING_BUCKETS.map((b) => ({ key: b.key, label: b.label })), rows: list, totals, totalCents: list.reduce((s, r) => s + r.totalCents, 0) };
}
