import type { VendorInvoiceInput } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { approveBill, billView, getBill, validateLines, voidBill } from '../accounting/payables';
import { defaultAccountCode } from './defaults';
import { acceptIssue, priceWithinTolerance, rematchBill } from './matching';

const TERMS_DAYS: Record<string, number> = { DUE_ON_RECEIPT: 0, COD: 0, AUTOPAY: 12, NET_7: 7, NET_15: 15, NET_30: 30, NET_45: 45 };
const INVOICEABLE_PO = ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'];

export async function listInvoices(companyId: string, today: string, filter: { status?: string; match?: string; vendorId?: string }) {
  const bills = await prisma.vendorBill.findMany({
    where: {
      companyId,
      ...(filter.status === 'REVIEW' ? { status: 'DRAFT' } : filter.status === 'UNPAID' ? { status: { in: ['OPEN', 'PARTIAL'] } } : filter.status ? { status: filter.status } : {}),
      ...(filter.match ? { matchStatus: filter.match } : { OR: [{ purchaseOrderId: { not: null } }, { vendor: { requiresPo: true } }, { status: 'DRAFT' }] }),
      ...(filter.vendorId && { vendorId: filter.vendorId }),
    },
    include: { vendor: true, purchaseOrder: true, matchIssues: { where: { resolution: 'OPEN' } } },
    orderBy: [{ issueDate: 'desc' }, { billNumber: 'desc' }],
    take: 300,
  });
  return bills.map((b) => ({
    ...billView(b, today),
    matchStatus: b.matchStatus,
    openIssues: b.matchIssues.length,
    issueTypes: [...new Set(b.matchIssues.map((i) => i.type))],
    purchaseOrder: b.purchaseOrder ? { id: b.purchaseOrder.id, poNumber: b.purchaseOrder.poNumber } : null,
  }));
}

/** Invoice with its three-way comparison: PO line vs received vs invoiced, plus every match issue. */
export async function getInvoice(companyId: string, id: string, today: string) {
  const base = await getBill(companyId, id, today);
  const bill = await prisma.vendorBill.findUniqueOrThrow({
    where: { id },
    include: {
      vendor: true,
      lines: { orderBy: { position: 'asc' } },
      matchIssues: { orderBy: [{ resolution: 'asc' }, { createdAt: 'asc' }] },
      purchaseOrder: { include: { lines: { include: { billLines: { include: { bill: true } } }, orderBy: { position: 'asc' } } } },
    },
  });
  const po = bill.purchaseOrder;
  const rows = (po?.lines ?? []).map((pl) => {
    const billed = bill.lines.filter((l) => l.poLineId === pl.id);
    const billedQty = billed.reduce((s, l) => s + (l.quantity ?? 0), 0);
    const billedUnit = billed[0]?.unitPriceCents ?? null;
    const invoicedElsewhere = pl.billLines
      .filter((l) => l.billId !== bill.id && ['OPEN', 'PARTIAL', 'PAID'].includes(l.bill.status))
      .reduce((s, l) => s + (l.quantity ?? 0), 0);
    return {
      poLineId: pl.id,
      description: pl.description,
      unit: pl.unit,
      orderedQty: pl.quantity,
      poUnitCents: pl.unitPriceCents,
      receivedQty: pl.receivedQty,
      invoicedElsewhere,
      billedQty,
      billedUnitCents: billedUnit,
      billedAmountCents: billed.reduce((s, l) => s + l.amountCents, 0),
      priceOk: billedUnit === null || priceWithinTolerance(pl.unitPriceCents, billedUnit),
      quantityOk: billedQty <= Math.max(0, pl.receivedQty - invoicedElsewhere),
    };
  });
  const extras = bill.lines.filter((l) => !l.poLineId).map((l) => ({ id: l.id, description: l.description, amountCents: l.amountCents, quantity: l.quantity, unitPriceCents: l.unitPriceCents }));
  return {
    ...base,
    vendor: { ...base.vendor, requiresPo: bill.vendor.requiresPo },
    matchStatus: bill.matchStatus,
    overrideReason: bill.overrideReason,
    purchaseOrder: po ? { id: po.id, poNumber: po.poNumber, status: po.status, totalCents: po.totalCents, orderDate: toIsoDay(po.orderDate) } : null,
    invoiceLines: bill.lines.map((l) => ({ id: l.id, poLineId: l.poLineId, accountId: l.accountId, description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
    comparison: rows,
    extras,
    issues: bill.matchIssues.map((i) => ({
      id: i.id, type: i.type, poLineId: i.poLineId, expected: i.expected, actual: i.actual, varianceCents: i.varianceCents, message: i.message,
      resolution: i.resolution, note: i.note, resolvedOn: i.resolvedOn ? toIsoDay(i.resolvedOn) : null,
    })),
  };
}

/** Suggested invoice lines for a PO: what was received and not yet invoiced, at the PO price. */
export async function invoiceDraftFromPo(companyId: string, poId: string) {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id: poId, companyId },
    include: { vendor: true, lines: { include: { billLines: { include: { bill: true } } }, orderBy: { position: 'asc' } } },
  });
  if (!po) throw AppError.notFound('Purchase order not found');
  return {
    vendorId: po.vendorId,
    purchaseOrderId: po.id,
    description: `${po.poNumber} – ${po.vendor.name}`,
    lines: po.lines
      .map((l) => {
        const invoiced = l.billLines.filter((b) => b.bill.status !== 'VOID').reduce((s, b) => s + (b.quantity ?? 0), 0);
        return { poLineId: l.id, accountId: l.accountId, description: l.description, quantity: Math.max(0, l.receivedQty - invoiced), unitPriceCents: l.unitPriceCents };
      })
      .filter((l) => l.quantity > 0),
  };
}

async function buildLines(db: Db, companyId: string, input: VendorInvoiceInput) {
  const vendor = await db.vendor.findFirst({ where: { id: input.vendorId, companyId } });
  if (!vendor) throw AppError.badRequest('Vendor not found');
  let poLines = new Map<string, { accountId: string }>();
  if (input.purchaseOrderId) {
    const po = await db.purchaseOrder.findFirst({ where: { id: input.purchaseOrderId, companyId }, include: { lines: true } });
    if (!po) throw AppError.badRequest('Purchase order not found');
    if (po.vendorId !== vendor.id) throw AppError.badRequest(`${po.poNumber} belongs to a different vendor`);
    if (!INVOICEABLE_PO.includes(po.status)) throw conflict(`${po.poNumber} is ${po.status.toLowerCase()}; only approved or ordered POs can be invoiced`);
    poLines = new Map(po.lines.map((l) => [l.id, l]));
  }
  const fallback = await db.ledgerAccount.findFirstOrThrow({ where: { companyId, code: defaultAccountCode(vendor.category) } });
  const lines = input.lines.map((l, i) => {
    if (l.poLineId && !poLines.has(l.poLineId)) throw AppError.badRequest(`Line ${i + 1}: not a line on the referenced PO`);
    if (l.poLineId && (l.quantity == null || l.unitPriceCents == null)) throw AppError.badRequest(`Line ${i + 1}: PO lines need a quantity and unit price`);
    const amount = l.quantity != null && l.unitPriceCents != null ? l.quantity * l.unitPriceCents : l.amountCents;
    if (!amount) throw AppError.badRequest(`Line ${i + 1}: enter an amount or a quantity and unit price`);
    return {
      poLineId: l.poLineId ?? null, accountId: l.accountId ?? (l.poLineId ? poLines.get(l.poLineId)!.accountId : fallback.id),
      description: l.description, quantity: l.quantity ?? null, unitPriceCents: l.unitPriceCents ?? null, amountCents: amount, position: i,
    };
  });
  await validateLines(companyId, lines);
  return { vendor, lines, total: lines.reduce((s, l) => s + l.amountCents, 0) };
}

/** Records a vendor invoice as a draft and runs the three-way match. Nothing posts until approval. */
export async function createInvoice(ctx: AccountingContext, input: VendorInvoiceInput) {
  return prisma.$transaction(async (tx) => {
    const { vendor, lines, total } = await buildLines(tx, ctx.companyId, input);
    const dueDate = input.dueDate ?? addDays(input.issueDate, TERMS_DAYS[vendor.paymentTerms] ?? 30);
    if (dueDate < input.issueDate) throw AppError.badRequest('Due date cannot be before the invoice date');
    const bill = await tx.vendorBill.create({
      data: {
        companyId: ctx.companyId, vendorId: vendor.id, purchaseOrderId: input.purchaseOrderId ?? null, billNumber: input.billNumber,
        description: input.description, memo: input.memo ?? null, issueDate: fromIsoDay(input.issueDate), dueDate: fromIsoDay(dueDate),
        amountCents: total, status: 'DRAFT', expenseAccountId: lines[0]!.accountId, lines: { create: lines },
      },
    });
    const status = await rematchBill(tx, bill.id, { today: ctx.businessDate });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'VendorBill', entityId: bill.id, summary: `Recorded ${vendor.name} invoice ${bill.billNumber} (match: ${status.toLowerCase()})` });
    return { id: bill.id, matchStatus: status };
  });
}

export async function updateInvoice(ctx: AccountingContext, id: string, input: VendorInvoiceInput) {
  return prisma.$transaction(async (tx) => {
    const bill = await tx.vendorBill.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!bill) throw AppError.notFound('Invoice not found');
    if (bill.status !== 'DRAFT') throw conflict('Approved invoices cannot be edited. Void it and record a corrected invoice.');
    const { lines, total } = await buildLines(tx, ctx.companyId, input);
    await tx.vendorBillLine.deleteMany({ where: { billId: id } });
    await tx.vendorBill.update({
      where: { id },
      data: {
        vendorId: input.vendorId, purchaseOrderId: input.purchaseOrderId ?? null, billNumber: input.billNumber, description: input.description,
        memo: input.memo ?? null, issueDate: fromIsoDay(input.issueDate), dueDate: fromIsoDay(input.dueDate ?? toIsoDay(bill.dueDate)),
        amountCents: total, expenseAccountId: lines[0]!.accountId, lines: { create: lines },
      },
    });
    const status = await rematchBill(tx, id, { today: ctx.businessDate });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'VendorBill', entityId: id, summary: `Edited invoice ${input.billNumber} (match: ${status.toLowerCase()})` });
    return { id, matchStatus: status };
  });
}

export async function rematchInvoice(ctx: AccountingContext, id: string) {
  const bill = await prisma.vendorBill.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!bill) throw AppError.notFound('Invoice not found');
  if (bill.status !== 'DRAFT') throw conflict('Only draft invoices are re-matched');
  return { id, matchStatus: await rematchBill(prisma, id, { today: ctx.businessDate }) };
}

export async function acceptMatchIssue(ctx: AccountingContext, billId: string, issueId: string, note: string) {
  return prisma.$transaction(async (tx) => {
    const bill = await tx.vendorBill.findFirst({ where: { id: billId, companyId: ctx.companyId } });
    if (!bill) throw AppError.notFound('Invoice not found');
    const status = await acceptIssue(tx, billId, issueId, note, ctx.businessDate);
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'VendorBill', entityId: billId, summary: `Accepted a match difference on ${bill.billNumber}`, changes: { issueId, note } });
    return { id: billId, matchStatus: status };
  });
}

export const approveInvoice = approveBill;
export const voidInvoice = voidBill;
