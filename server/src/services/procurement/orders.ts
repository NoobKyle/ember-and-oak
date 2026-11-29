import type { GoodsReceiptInput, PurchaseOrderInput } from '@ember/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { formatEntryNumber } from '../accounting/posting';
import { defaultAccountCode, formatPoNumber, formatReceiptNumber } from './defaults';
import { rematchBill } from './matching';
import { stockFromReceipt } from '../inventory/stock';

const OPEN_PO = ['SUBMITTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'];
const AWAITING_DELIVERY = ['ORDERED', 'PARTIALLY_RECEIVED'];

type PoWithAll = Prisma.PurchaseOrderGetPayload<{
  include: {
    vendor: true;
    lines: { include: { account: true; billLines: { include: { bill: true } } } };
    receipts: { include: { lines: true; receivedBy: true } };
    bills: true;
    requests: { include: { requestedBy: true } };
  };
}>;

const name = (e: { firstName: string; lastName: string; preferredName?: string | null } | null) => (e ? `${e.preferredName ?? e.firstName} ${e.lastName}` : null);

export function poSummary(po: Prisma.PurchaseOrderGetPayload<{ include: { vendor: true; lines: true } }>, today: string) {
  const ordered = po.lines.reduce((s, l) => s + l.quantity, 0);
  const received = po.lines.reduce((s, l) => s + l.receivedQty, 0);
  const expected = toIsoDay(po.expectedDate);
  return {
    id: po.id,
    poNumber: po.poNumber,
    vendor: { id: po.vendor.id, name: po.vendor.name },
    orderDate: toIsoDay(po.orderDate),
    expectedDate: expected,
    status: po.status,
    totalCents: po.totalCents,
    lineCount: po.lines.length,
    receivedPct: ordered ? Math.round((received / ordered) * 100) : 0,
    isLate: AWAITING_DELIVERY.includes(po.status) && expected < today,
    daysLate: AWAITING_DELIVERY.includes(po.status) && expected < today ? daysBetween(expected, today) : 0,
  };
}

export async function listOrders(companyId: string, today: string, filter: { status?: string; vendorId?: string; q?: string }) {
  const orders = await prisma.purchaseOrder.findMany({
    where: {
      companyId,
      ...(filter.status === 'OPEN' ? { status: { in: OPEN_PO } } : filter.status === 'AWAITING' ? { status: { in: AWAITING_DELIVERY } } : filter.status ? { status: filter.status } : {}),
      ...(filter.vendorId && { vendorId: filter.vendorId }),
      ...(filter.q && { OR: [{ poNumber: { contains: filter.q } }, { vendor: { name: { contains: filter.q } } }] }),
    },
    include: { vendor: true, lines: true },
    orderBy: [{ orderDate: 'desc' }, { poNumber: 'desc' }],
  });
  return orders.map((o) => poSummary(o, today));
}

export async function getOrder(companyId: string, id: string, today: string) {
  const po: PoWithAll | null = await prisma.purchaseOrder.findFirst({
    where: { id, companyId },
    include: {
      vendor: true,
      lines: { include: { account: true, billLines: { include: { bill: true } } }, orderBy: { position: 'asc' } },
      receipts: { include: { lines: true, receivedBy: true }, orderBy: { receivedOn: 'asc' } },
      bills: true,
      requests: { include: { requestedBy: true } },
    },
  });
  if (!po) throw AppError.notFound('Purchase order not found');
  const entries = await prisma.journalEntry.findMany({ where: { id: { in: po.bills.flatMap((b) => [b.accrualEntryId, b.paymentEntryId]).filter(Boolean) as string[] } } });
  const entryById = new Map(entries.map((e) => [e.id, { id: e.id, number: formatEntryNumber(e.entryNumber) }]));
  const timeline = [
    { label: 'Created', date: po.createdAt.toISOString().slice(0, 10) },
    po.submittedAt && { label: 'Submitted for approval', date: toIsoDay(po.submittedAt) },
    po.approvedAt && { label: 'Approved', date: toIsoDay(po.approvedAt) },
    po.orderedAt && { label: 'Sent to vendor', date: toIsoDay(po.orderedAt) },
    ...po.receipts.map((r) => ({ label: `Received ${r.receiptNumber}`, date: toIsoDay(r.receivedOn) })),
    ...po.bills.map((b) => ({ label: `Invoice ${b.billNumber} (${b.status.toLowerCase()})`, date: toIsoDay(b.issueDate) })),
    po.cancelledReason && { label: `Cancelled: ${po.cancelledReason}`, date: toIsoDay(po.updatedAt) },
  ].filter(Boolean);

  return {
    ...poSummary(po, today),
    vendor: { id: po.vendor.id, name: po.vendor.name, paymentTerms: po.vendor.paymentTerms, status: po.vendor.status, email: po.vendor.email },
    notes: po.notes,
    reviewNote: po.reviewNote,
    cancelledReason: po.cancelledReason,
    lines: po.lines.map((l) => {
      const invoiced = l.billLines.filter((b) => b.bill.status !== 'VOID' && b.bill.status !== 'DRAFT').reduce((s, b) => s + (b.quantity ?? 0), 0);
      return {
        id: l.id, itemId: l.itemId, description: l.description, unit: l.unit, quantity: l.quantity, unitPriceCents: l.unitPriceCents,
        amountCents: l.amountCents, receivedQty: l.receivedQty, invoicedQty: invoiced, openQty: l.quantity - l.receivedQty,
        account: { id: l.accountId, code: l.account.code, name: l.account.name },
      };
    }),
    receipts: po.receipts.map((r) => ({
      id: r.id, receiptNumber: r.receiptNumber, receivedOn: toIsoDay(r.receivedOn), receivedBy: name(r.receivedBy), notes: r.notes,
      lines: r.lines.map((l) => ({ poLineId: l.poLineId, quantityReceived: l.quantityReceived, quantityRejected: l.quantityRejected, note: l.note })),
      onTime: toIsoDay(r.receivedOn) <= toIsoDay(po.expectedDate),
    })),
    invoices: po.bills.map((b) => ({
      id: b.id, billNumber: b.billNumber, issueDate: toIsoDay(b.issueDate), amountCents: b.amountCents, status: b.status, matchStatus: b.matchStatus,
      accrualEntry: b.accrualEntryId ? entryById.get(b.accrualEntryId) ?? null : null,
    })),
    requests: po.requests.map((r) => ({ id: r.id, requestNumber: r.requestNumber, requestedBy: name(r.requestedBy) })),
    timeline,
  };
}

async function nextNumber(db: Db, companyId: string, model: 'po' | 'gr') {
  if (model === 'po') {
    const last = await db.purchaseOrder.findMany({ where: { companyId }, select: { poNumber: true } });
    return formatPoNumber(Math.max(1000, ...last.map((p) => Number(p.poNumber.slice(3)) || 0)) + 1);
  }
  const last = await db.goodsReceipt.findMany({ where: { companyId }, select: { receiptNumber: true } });
  return formatReceiptNumber(Math.max(1000, ...last.map((p) => Number(p.receiptNumber.slice(3)) || 0)) + 1);
}

async function resolveLines(db: Db, companyId: string, vendorId: string, lines: PurchaseOrderInput['lines']) {
  const vendor = await db.vendor.findFirst({ where: { id: vendorId, companyId } });
  if (!vendor) throw AppError.badRequest('Vendor not found');
  if (vendor.status === 'ON_HOLD') throw conflict(`${vendor.name} is on hold${vendor.statusReason ? ` (${vendor.statusReason})` : ''}. Resolve the hold before ordering.`);
  if (vendor.status === 'INACTIVE') throw conflict(`${vendor.name} is inactive`);
  const defaultAccount = await db.ledgerAccount.findFirstOrThrow({ where: { companyId, code: defaultAccountCode(vendor.category) } });
  const items = await db.purchaseItem.findMany({ where: { vendorId, id: { in: lines.map((l) => l.itemId).filter(Boolean) as string[] } } });
  const itemById = new Map(items.map((i) => [i.id, i]));
  return {
    vendor,
    lines: lines.map((l, i) => {
      const item = l.itemId ? itemById.get(l.itemId) : undefined;
      if (l.itemId && !item) throw AppError.badRequest(`Line ${i + 1}: catalog item does not belong to ${vendor.name}`);
      return {
        itemId: item?.id ?? null, description: l.description, unit: item?.unit ?? l.unit, accountId: l.accountId ?? item?.accountId ?? defaultAccount.id,
        quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.quantity * l.unitPriceCents, position: i,
      };
    }),
  };
}

export async function createOrder(ctx: AccountingContext, input: PurchaseOrderInput, opts: { db?: Db; requestIds?: string[] } = {}) {
  const run = async (db: Db) => {
    const { vendor, lines } = await resolveLines(db, ctx.companyId, input.vendorId, input.lines);
    const po = await db.purchaseOrder.create({
      data: {
        companyId: ctx.companyId, poNumber: await nextNumber(db, ctx.companyId, 'po'), vendorId: vendor.id,
        orderDate: fromIsoDay(input.orderDate), expectedDate: fromIsoDay(input.expectedDate), status: 'DRAFT', notes: input.notes ?? null,
        totalCents: lines.reduce((s, l) => s + l.amountCents, 0), lines: { create: lines },
      },
    });
    await audit(db, ctx, { action: 'CREATE', entityType: 'PurchaseOrder', entityId: po.id, summary: `Drafted ${po.poNumber} for ${vendor.name}` });
    return po;
  };
  return opts.db ? run(opts.db) : prisma.$transaction(run);
}

async function loadOrder(db: Db, ctx: AccountingContext, id: string) {
  const po = await db.purchaseOrder.findFirst({ where: { id, companyId: ctx.companyId }, include: { lines: true, vendor: true } });
  if (!po) throw AppError.notFound('Purchase order not found');
  return po;
}

export async function updateOrder(ctx: AccountingContext, id: string, input: PurchaseOrderInput) {
  return prisma.$transaction(async (tx) => {
    const po = await loadOrder(tx, ctx, id);
    if (po.status !== 'DRAFT') throw conflict(`${po.poNumber} is ${po.status.toLowerCase().replace('_', ' ')}. Only drafts can be edited.`);
    const { lines } = await resolveLines(tx, ctx.companyId, input.vendorId, input.lines);
    await tx.purchaseOrderLine.deleteMany({ where: { poId: id } });
    return tx.purchaseOrder.update({
      where: { id },
      data: {
        vendorId: input.vendorId, orderDate: fromIsoDay(input.orderDate), expectedDate: fromIsoDay(input.expectedDate), notes: input.notes ?? null,
        totalCents: lines.reduce((s, l) => s + l.amountCents, 0), lines: { create: lines },
      },
    });
  });
}

export async function deleteOrder(ctx: AccountingContext, id: string) {
  const po = await loadOrder(prisma, ctx, id);
  if (po.status !== 'DRAFT') throw conflict('Only draft purchase orders can be deleted. Cancel it instead.');
  await prisma.$transaction(async (tx) => {
    await tx.purchaseRequest.updateMany({ where: { purchaseOrderId: id }, data: { status: 'APPROVED', purchaseOrderId: null } });
    await tx.purchaseOrder.delete({ where: { id } });
    await audit(tx, ctx, { action: 'DELETE', entityType: 'PurchaseOrder', entityId: id, summary: `Deleted draft ${po.poNumber}` });
  });
}

/** Moves a PO one step through its approval/ordering workflow. */
async function transition(ctx: AccountingContext, id: string, from: string[], to: string, data: Prisma.PurchaseOrderUpdateInput, summary: (po: { poNumber: string; vendor: { name: string } }) => string) {
  return prisma.$transaction(async (tx) => {
    const po = await loadOrder(tx, ctx, id);
    if (!from.includes(po.status)) throw conflict(`${po.poNumber} is ${po.status.toLowerCase().replace(/_/g, ' ')}; it can’t be moved to ${to.toLowerCase()}.`);
    if (to !== 'CANCELLED' && to !== 'DRAFT' && po.lines.length === 0) throw conflict('Add at least one line first');
    const updated = await tx.purchaseOrder.update({ where: { id }, data: { status: to, ...data } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'PurchaseOrder', entityId: id, summary: summary(po) });
    return updated;
  });
}

export const submitOrder = (ctx: AccountingContext, id: string) =>
  transition(ctx, id, ['DRAFT'], 'SUBMITTED', { submittedAt: new Date(), reviewNote: null }, (po) => `Submitted ${po.poNumber} for approval`);

export const approveOrder = (ctx: AccountingContext, id: string, note?: string | null) =>
  transition(ctx, id, ['SUBMITTED'], 'APPROVED', { approvedAt: new Date(), approvedById: ctx.userId, reviewNote: note ?? null }, (po) => `Approved ${po.poNumber}`);

export const rejectOrder = (ctx: AccountingContext, id: string, note?: string | null) =>
  transition(ctx, id, ['SUBMITTED'], 'DRAFT', { submittedAt: null, reviewNote: note ?? 'Returned for changes' }, (po) => `Returned ${po.poNumber} to draft`);

export const markOrdered = (ctx: AccountingContext, id: string) =>
  transition(ctx, id, ['APPROVED'], 'ORDERED', { orderedAt: fromIsoDay(ctx.businessDate) }, (po) => `Sent ${po.poNumber} to ${po.vendor.name}`);

export async function cancelOrder(ctx: AccountingContext, id: string, reason: string) {
  const receipts = await prisma.goodsReceipt.count({ where: { poId: id } });
  if (receipts) throw conflict('Goods have already been received on this PO. Close it out by invoicing what arrived instead of cancelling.');
  return transition(ctx, id, ['DRAFT', 'SUBMITTED', 'APPROVED', 'ORDERED'], 'CANCELLED', { cancelledReason: reason }, (po) => `Cancelled ${po.poNumber}: ${reason}`);
}

/** Records a delivery against an ordered PO. Over-receipt is rejected; status follows the received quantities. */
export async function receiveOrder(ctx: AccountingContext, id: string, input: GoodsReceiptInput) {
  return prisma.$transaction(async (tx) => {
    const po = await loadOrder(tx, ctx, id);
    if (!AWAITING_DELIVERY.includes(po.status)) {
      throw conflict(po.status === 'RECEIVED' ? `${po.poNumber} is already fully received` : `Mark ${po.poNumber} as ordered before receiving goods`);
    }
    if (input.receivedOn < toIsoDay(po.orderDate)) throw AppError.badRequest('Receipt date cannot be before the order date');
    if (input.receivedOn > ctx.businessDate) throw AppError.badRequest('Receipt date cannot be in the future');
    const lineById = new Map(po.lines.map((l) => [l.id, l]));
    const lines = input.lines.filter((l) => l.quantityReceived > 0 || l.quantityRejected > 0);
    if (!lines.length) throw AppError.badRequest('Enter a received quantity for at least one line');
    for (const l of lines) {
      const pl = lineById.get(l.poLineId);
      if (!pl) throw AppError.badRequest('Receipt line does not belong to this PO');
      if (pl.receivedQty + l.quantityReceived > pl.quantity) {
        throw conflict(`${pl.description}: receiving ${l.quantityReceived} would exceed the ${pl.quantity} ordered (${pl.receivedQty} already received)`);
      }
    }
    const receipt = await tx.goodsReceipt.create({
      data: {
        companyId: ctx.companyId, receiptNumber: await nextNumber(tx, ctx.companyId, 'gr'), poId: id, receivedOn: fromIsoDay(input.receivedOn),
        receivedById: input.receivedById ?? null, notes: input.notes ?? null,
        lines: { create: lines.map((l) => ({ poLineId: l.poLineId, quantityReceived: l.quantityReceived, quantityRejected: l.quantityRejected, note: l.note ?? null })) },
      },
    });
    for (const l of lines) {
      if (l.quantityReceived) await tx.purchaseOrderLine.update({ where: { id: l.poLineId }, data: { receivedQty: { increment: l.quantityReceived } } });
    }
    const after = await tx.purchaseOrderLine.findMany({ where: { poId: id } });
    const complete = after.every((l) => l.receivedQty >= l.quantity);
    await tx.purchaseOrder.update({ where: { id }, data: { status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED', receivedAt: complete ? fromIsoDay(input.receivedOn) : null } });
    // Stocked items go on the shelf at the PO price; the GL follows when the invoice is approved.
    const receiver = input.receivedById ? await tx.employee.findUnique({ where: { id: input.receivedById } }) : null;
    await stockFromReceipt(tx, ctx, receipt.id, name(receiver));
    // Draft invoices waiting on this delivery may now match.
    for (const b of await tx.vendorBill.findMany({ where: { purchaseOrderId: id, status: 'DRAFT' } })) await rematchBill(tx, b.id, { today: ctx.businessDate });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'GoodsReceipt', entityId: receipt.id, summary: `Received ${receipt.receiptNumber} against ${po.poNumber}` });
    return receipt;
  });
}
