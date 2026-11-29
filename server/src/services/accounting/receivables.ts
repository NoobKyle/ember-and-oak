import { applyRateBps, multiplyQuantity, type PaymentMethod } from '@ember/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { AGING_BUCKETS, bucketFor, resolveCashAccount, type AgingKey } from './payables';
import { formatEntryNumber, postEntry, reverseEntry } from './posting';

/** Dallas combined sales tax: 8.25% in basis points. */
export const SALES_TAX_BPS = 825;
const OPEN = ['OPEN', 'PARTIAL'];
const TERMS_DAYS: Record<string, number> = { DUE_ON_RECEIPT: 0, NET_15: 15, NET_30: 30, NET_45: 45 };

export interface InvoiceLineInput {
  accountId: string;
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
  taxable: boolean;
}

export interface InvoiceInput {
  customerId: string;
  invoiceNumber?: string | null;
  issueDate: string;
  dueDate?: string | null;
  description: string;
  memo?: string | null;
  lines: InvoiceLineInput[];
}

export interface CustomerInput {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  paymentTerms?: string;
  notes?: string | null;
}

/** Line amounts and tax in integer cents. Tax is rounded once on the taxable subtotal. */
export function priceInvoice(lines: InvoiceLineInput[]) {
  const priced = lines.map((l) => ({ ...l, amountCents: multiplyQuantity(l.unitPriceCents, l.quantityMilli) }));
  const subtotal = priced.reduce((s, l) => s + l.amountCents, 0);
  const taxable = priced.filter((l) => l.taxable).reduce((s, l) => s + l.amountCents, 0);
  const tax = applyRateBps(taxable, SALES_TAX_BPS);
  return { lines: priced, subtotalCents: subtotal, taxCents: tax, totalCents: subtotal + tax };
}

type InvoiceWithCustomer = Prisma.CustomerInvoiceGetPayload<{ include: { customer: true } }>;

export function invoiceView(i: InvoiceWithCustomer, today: string) {
  const due = toIsoDay(i.dueDate);
  const open = OPEN.includes(i.status);
  return {
    id: i.id,
    invoiceNumber: i.invoiceNumber,
    customer: { id: i.customer.id, name: i.customer.name },
    description: i.description,
    memo: i.memo,
    issueDate: toIsoDay(i.issueDate),
    dueDate: due,
    subtotalCents: i.subtotalCents,
    taxCents: i.taxCents,
    totalCents: i.totalCents,
    paidCents: i.paidCents,
    balanceCents: i.totalCents - i.paidCents,
    status: i.status,
    isOverdue: open && due < today,
    daysPastDue: open ? Math.max(0, daysBetween(due, today)) : 0,
    paidOn: i.paidOn ? toIsoDay(i.paidOn) : null,
  };
}

// ── Customers ─────────────────────────────────────────────────────────────

export async function listCustomers(companyId: string, today: string) {
  const customers = await prisma.customer.findMany({ where: { companyId }, include: { invoices: true }, orderBy: { name: 'asc' } });
  return customers.map((c) => {
    const open = c.invoices.filter((i) => OPEN.includes(i.status));
    return {
      id: c.id, name: c.name, contactName: c.contactName, email: c.email, phone: c.phone, paymentTerms: c.paymentTerms,
      status: c.status, notes: c.notes,
      openBalanceCents: open.reduce((s, i) => s + i.totalCents - i.paidCents, 0),
      overdueCents: open.filter((i) => toIsoDay(i.dueDate) < today).reduce((s, i) => s + i.totalCents - i.paidCents, 0),
      invoiceCount: c.invoices.length,
      lifetimeSalesCents: c.invoices.filter((i) => i.status !== 'VOID' && i.status !== 'DRAFT').reduce((s, i) => s + i.subtotalCents, 0),
    };
  });
}

export async function createCustomer(ctx: AccountingContext, input: CustomerInput) {
  const exists = await prisma.customer.findUnique({ where: { companyId_name: { companyId: ctx.companyId, name: input.name } } });
  if (exists) throw conflict(`Customer ${input.name} already exists`);
  const c = await prisma.customer.create({ data: { ...input, companyId: ctx.companyId, paymentTerms: input.paymentTerms ?? 'NET_30' } });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Customer', entityId: c.id, summary: `Added customer ${c.name}` });
  return c;
}

export async function updateCustomer(ctx: AccountingContext, id: string, input: Partial<CustomerInput>) {
  const c = await prisma.customer.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!c) throw AppError.notFound('Customer not found');
  return prisma.customer.update({ where: { id }, data: input });
}

// ── Invoices ──────────────────────────────────────────────────────────────

export async function listInvoices(companyId: string, today: string, filter: { status?: string; customerId?: string; overdue?: boolean }) {
  const invoices = await prisma.customerInvoice.findMany({
    where: {
      companyId,
      ...(filter.status === 'UNPAID' ? { status: { in: OPEN } } : filter.status ? { status: filter.status } : {}),
      ...(filter.customerId && { customerId: filter.customerId }),
      ...(filter.overdue && { status: { in: OPEN }, dueDate: { lt: fromIsoDay(today) } }),
    },
    include: { customer: true },
    orderBy: [{ issueDate: 'desc' }, { invoiceNumber: 'desc' }],
  });
  return invoices.map((i) => invoiceView(i, today));
}

export async function getInvoice(companyId: string, id: string, today: string) {
  const i = await prisma.customerInvoice.findFirst({
    where: { id, companyId },
    include: { customer: true, lines: { include: { account: true }, orderBy: { position: 'asc' } }, payments: { orderBy: { date: 'asc' } } },
  });
  if (!i) throw AppError.notFound('Invoice not found');
  const entryIds = [i.accrualEntryId, ...i.payments.map((p) => p.entryId)].filter(Boolean) as string[];
  const entries = await prisma.journalEntry.findMany({ where: { OR: [{ id: { in: entryIds } }, { reversalOfId: { in: entryIds } }] }, orderBy: { entryNumber: 'asc' } });
  return {
    ...invoiceView(i, today),
    customerDetail: { contactName: i.customer.contactName, email: i.customer.email, paymentTerms: i.customer.paymentTerms },
    lines: i.lines.map((l) => ({
      id: l.id, accountId: l.accountId, accountCode: l.account.code, accountName: l.account.name, description: l.description,
      quantityMilli: l.quantityMilli, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents, taxable: l.taxable,
    })),
    payments: i.payments.map((p) => ({ id: p.id, date: toIsoDay(p.date), amountCents: p.amountCents, method: p.method, reference: p.reference, entryId: p.entryId })),
    entries: entries.map((e) => ({ id: e.id, number: formatEntryNumber(e.entryNumber), date: toIsoDay(e.date), memo: e.memo })),
  };
}

async function validateInvoiceLines(companyId: string, lines: InvoiceLineInput[]) {
  if (lines.length === 0) throw AppError.badRequest('An invoice needs at least one line');
  lines.forEach((l, i) => {
    if (!Number.isSafeInteger(l.unitPriceCents) || l.unitPriceCents <= 0) throw AppError.badRequest(`Line ${i + 1}: price must be positive`);
    if (!Number.isSafeInteger(l.quantityMilli) || l.quantityMilli <= 0) throw AppError.badRequest(`Line ${i + 1}: quantity must be positive`);
  });
  const accounts = await prisma.ledgerAccount.findMany({ where: { companyId, id: { in: lines.map((l) => l.accountId) } } });
  if (accounts.length !== new Set(lines.map((l) => l.accountId)).size) throw AppError.badRequest('Revenue account not found');
  const bad = accounts.find((a) => a.type !== 'REVENUE' || !a.isActive);
  if (bad) throw AppError.badRequest(`${bad.code} ${bad.name} is not an active revenue account`);
}

async function nextInvoiceNumber(companyId: string) {
  const count = await prisma.customerInvoice.count({ where: { companyId } });
  return `INV-${String(2000 + count + 1)}`;
}

export async function createInvoice(ctx: AccountingContext, input: InvoiceInput) {
  await validateInvoiceLines(ctx.companyId, input.lines);
  const customer = await prisma.customer.findFirst({ where: { id: input.customerId, companyId: ctx.companyId } });
  if (!customer) throw AppError.badRequest('Customer not found');
  const invoiceNumber = input.invoiceNumber || (await nextInvoiceNumber(ctx.companyId));
  const dup = await prisma.customerInvoice.findUnique({ where: { companyId_invoiceNumber: { companyId: ctx.companyId, invoiceNumber } } });
  if (dup) throw conflict(`Invoice number ${invoiceNumber} is already used`);
  const priced = priceInvoice(input.lines);
  const invoice = await prisma.customerInvoice.create({
    data: {
      companyId: ctx.companyId, customerId: customer.id, invoiceNumber, description: input.description, memo: input.memo ?? null,
      issueDate: fromIsoDay(input.issueDate), dueDate: fromIsoDay(input.dueDate ?? addDays(input.issueDate, TERMS_DAYS[customer.paymentTerms] ?? 30)),
      subtotalCents: priced.subtotalCents, taxCents: priced.taxCents, totalCents: priced.totalCents, status: 'DRAFT',
      lines: { create: priced.lines.map((l, i) => ({ ...l, position: i })) },
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'CustomerInvoice', entityId: invoice.id, summary: `Drafted invoice ${invoiceNumber}` });
  return invoice;
}

/**
 * Issuing recognizes revenue when earned (accrual): Dr Accounts Receivable for
 * the total, Cr revenue per line, Cr Sales Tax Payable.
 */
export async function issueInvoice(ctx: AccountingContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.customerInvoice.findFirst({ where: { id, companyId: ctx.companyId }, include: { lines: true, customer: true } });
    if (!inv) throw AppError.notFound('Invoice not found');
    if (inv.status !== 'DRAFT') throw conflict(`Invoice is already ${inv.status.toLowerCase()}`);
    const [ar, salesTax] = await Promise.all([
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '1100' } }),
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '2100' } }),
    ]);
    const entry = await postEntry(tx, ctx, {
      date: toIsoDay(inv.issueDate), memo: `Invoice ${inv.invoiceNumber} – ${inv.customer.name}`, reference: inv.invoiceNumber, source: 'SALES',
      lines: [
        { accountId: ar.id, debitCents: inv.totalCents, creditCents: 0 },
        ...inv.lines.map((l) => ({ accountId: l.accountId, debitCents: 0, creditCents: l.amountCents, memo: l.description })),
        ...(inv.taxCents > 0 ? [{ accountId: salesTax.id, debitCents: 0, creditCents: inv.taxCents }] : []),
      ],
    });
    const updated = await tx.customerInvoice.update({ where: { id }, data: { status: 'OPEN', accrualEntryId: entry.id, issuedAt: new Date() } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'CustomerInvoice', entityId: id, summary: `Issued ${inv.invoiceNumber}; posted ${formatEntryNumber(entry.entryNumber)}` });
    return updated;
  });
}

/** Records money received: Dr cash, Cr Accounts Receivable. */
export async function receivePayment(ctx: AccountingContext, id: string, input: { date: string; amountCents: number; method: PaymentMethod; reference?: string | null; toAccountId?: string | null }) {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw AppError.badRequest('Payment amount must be positive');
  return prisma.$transaction(async (tx) => {
    const inv = await tx.customerInvoice.findFirst({ where: { id, companyId: ctx.companyId }, include: { customer: true } });
    if (!inv) throw AppError.notFound('Invoice not found');
    if (!OPEN.includes(inv.status)) throw conflict(inv.status === 'DRAFT' ? 'Issue the invoice before recording payment' : `Invoice is ${inv.status.toLowerCase()}`);
    const balance = inv.totalCents - inv.paidCents;
    if (input.amountCents > balance) throw AppError.badRequest(`Payment exceeds the open balance of ${(balance / 100).toFixed(2)}`);
    const [ar, cash] = await Promise.all([
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '1100' } }),
      resolveCashAccount(tx, ctx.companyId, input.toAccountId),
    ]);
    const entry = await postEntry(tx, ctx, {
      date: input.date, memo: `Customer payment – ${inv.customer.name} ${inv.invoiceNumber}`, reference: input.reference ?? inv.invoiceNumber, source: 'SALES',
      lines: [
        { accountId: cash.id, debitCents: input.amountCents, creditCents: 0 },
        { accountId: ar.id, debitCents: 0, creditCents: input.amountCents },
      ],
    });
    const payment = await tx.customerPayment.create({
      data: { invoiceId: id, date: fromIsoDay(input.date), amountCents: input.amountCents, method: input.method, reference: input.reference ?? null, toAccountId: cash.id, entryId: entry.id },
    });
    const paid = inv.paidCents + input.amountCents;
    await tx.customerInvoice.update({
      where: { id },
      data: { paidCents: paid, status: paid === inv.totalCents ? 'PAID' : 'PARTIAL', paidOn: paid === inv.totalCents ? fromIsoDay(input.date) : null, paymentEntryId: entry.id },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'CustomerPayment', entityId: payment.id, summary: `Received ${(input.amountCents / 100).toFixed(2)} on ${inv.invoiceNumber}` });
    return payment;
  });
}

export async function voidInvoice(ctx: AccountingContext, id: string, input: { date?: string; reason: string }) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.customerInvoice.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!inv) throw AppError.notFound('Invoice not found');
    if (inv.status === 'VOID') throw conflict('Invoice is already void');
    if (inv.paidCents > 0) throw conflict('Invoices with payments cannot be voided. Issue a credit instead.');
    if (inv.accrualEntryId) {
      await reverseEntry(tx, ctx, inv.accrualEntryId, { date: input.date, memo: `Void invoice ${inv.invoiceNumber}: ${input.reason}`, allowSourceDocuments: true });
    }
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'CustomerInvoice', entityId: id, summary: `Voided ${inv.invoiceNumber}`, changes: { reason: input.reason } });
    return tx.customerInvoice.update({ where: { id }, data: { status: 'VOID', memo: `Void: ${input.reason}` } });
  });
}

export async function receivablesAging(companyId: string, asOf: string) {
  const end = new Date(`${asOf}T23:59:59.999Z`);
  const invoices = await prisma.customerInvoice.findMany({
    where: { companyId, status: { in: ['OPEN', 'PARTIAL', 'PAID'] }, issueDate: { lte: end } },
    include: { customer: true, payments: { where: { date: { lte: end } } } },
  });
  const empty = (): Record<AgingKey, number> => ({ current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0 });
  const rows = new Map<string, { customerId: string; name: string; buckets: Record<AgingKey, number>; totalCents: number }>();
  const totals = empty();
  for (const i of invoices) {
    const open = i.totalCents - i.payments.reduce((s, p) => s + p.amountCents, 0);
    if (open <= 0) continue;
    const key = bucketFor(daysBetween(toIsoDay(i.dueDate), asOf));
    const row = rows.get(i.customerId) ?? { customerId: i.customerId, name: i.customer.name, buckets: empty(), totalCents: 0 };
    row.buckets[key] += open;
    row.totalCents += open;
    totals[key] += open;
    rows.set(i.customerId, row);
  }
  const list = [...rows.values()].sort((a, b) => b.totalCents - a.totalCents);
  return { asOf, buckets: AGING_BUCKETS.map((b) => ({ key: b.key, label: b.label })), rows: list, totals, totalCents: list.reduce((s, r) => s + r.totalCents, 0) };
}
