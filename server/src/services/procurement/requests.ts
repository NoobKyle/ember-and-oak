import type { PurchaseRequestCreateInput } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { formatRequestNumber } from './defaults';
import { createOrder } from './orders';

export async function listRequests(companyId: string, filter: { status?: string }) {
  const rows = await prisma.purchaseRequest.findMany({
    where: { companyId, ...(filter.status && { status: filter.status }) },
    include: { requestedBy: true, vendor: true, purchaseOrder: true, lines: { orderBy: { position: 'asc' } } },
    orderBy: [{ requestedOn: 'desc' }, { requestNumber: 'desc' }],
  });
  return rows.map((r) => ({
    id: r.id,
    requestNumber: r.requestNumber,
    requestedBy: { id: r.requestedBy.id, name: `${r.requestedBy.preferredName ?? r.requestedBy.firstName} ${r.requestedBy.lastName}`, jobTitle: r.requestedBy.jobTitle },
    vendor: r.vendor ? { id: r.vendor.id, name: r.vendor.name } : null,
    requestedOn: toIsoDay(r.requestedOn),
    neededBy: r.neededBy ? toIsoDay(r.neededBy) : null,
    justification: r.justification,
    status: r.status,
    reviewNote: r.reviewNote,
    reviewedOn: r.reviewedOn ? toIsoDay(r.reviewedOn) : null,
    purchaseOrder: r.purchaseOrder ? { id: r.purchaseOrder.id, poNumber: r.purchaseOrder.poNumber, status: r.purchaseOrder.status } : null,
    lines: r.lines.map((l) => ({ id: l.id, itemId: l.itemId, description: l.description, quantity: l.quantity, estUnitCents: l.estUnitCents })),
    estimatedCents: r.lines.reduce((s, l) => s + l.quantity * l.estUnitCents, 0),
  }));
}

/** Step 1: someone asks for a purchase. Defaults the requester to the owner. */
export async function createRequest(ctx: AccountingContext, input: PurchaseRequestCreateInput) {
  const requester = input.requestedById
    ? await prisma.employee.findFirst({ where: { id: input.requestedById, companyId: ctx.companyId } })
    : await prisma.employee.findFirst({ where: { companyId: ctx.companyId, user: { id: ctx.userId } } });
  if (!requester) throw AppError.badRequest('Requester not found');
  if (input.vendorId && !(await prisma.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } }))) throw AppError.badRequest('Vendor not found');
  const count = await prisma.purchaseRequest.count({ where: { companyId: ctx.companyId } });
  const request = await prisma.purchaseRequest.create({
    data: {
      companyId: ctx.companyId, requestNumber: formatRequestNumber(1001 + count), requestedById: requester.id, vendorId: input.vendorId ?? null,
      requestedOn: fromIsoDay(ctx.businessDate), neededBy: input.neededBy ? fromIsoDay(input.neededBy) : null, justification: input.justification,
      lines: { create: input.lines.map((l, i) => ({ itemId: l.itemId ?? null, description: l.description, quantity: l.quantity, estUnitCents: l.estUnitCents, position: i })) },
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'PurchaseRequest', entityId: request.id, summary: `${request.requestNumber} submitted by ${requester.firstName} ${requester.lastName}` });
  return request;
}

/** Step 2: the owner reviews the request. */
export async function reviewRequest(ctx: AccountingContext, id: string, decision: 'APPROVED' | 'REJECTED', note?: string | null) {
  const r = await prisma.purchaseRequest.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!r) throw AppError.notFound('Request not found');
  if (r.status !== 'SUBMITTED') throw conflict(`${r.requestNumber} has already been ${r.status.toLowerCase()}`);
  const updated = await prisma.purchaseRequest.update({ where: { id }, data: { status: decision, reviewNote: note ?? null, reviewedOn: fromIsoDay(ctx.businessDate) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'PurchaseRequest', entityId: id, summary: `${decision === 'APPROVED' ? 'Approved' : 'Rejected'} ${r.requestNumber}` });
  return updated;
}

/** Step 3: an approved request becomes a draft purchase order at catalog (or estimated) prices. */
export async function convertRequest(ctx: AccountingContext, id: string, input: { vendorId?: string; expectedDate?: string }) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.purchaseRequest.findFirst({ where: { id, companyId: ctx.companyId }, include: { lines: { include: { item: true }, orderBy: { position: 'asc' } } } });
    if (!r) throw AppError.notFound('Request not found');
    if (r.status !== 'APPROVED') throw conflict(r.status === 'CONVERTED' ? `${r.requestNumber} is already on a purchase order` : `Approve ${r.requestNumber} before creating a PO`);
    const vendorId = input.vendorId ?? r.vendorId;
    if (!vendorId) throw AppError.badRequest('Choose a vendor for this purchase order');
    const orderDate = ctx.businessDate;
    const expected = input.expectedDate ?? (r.neededBy && toIsoDay(r.neededBy) > orderDate ? toIsoDay(r.neededBy) : addDays(orderDate, 5));
    const po = await createOrder(
      ctx,
      {
        vendorId, orderDate, expectedDate: expected, notes: `From ${r.requestNumber}: ${r.justification}`,
        lines: r.lines.map((l) => ({
          itemId: l.item && l.item.vendorId === vendorId ? l.itemId : null, description: l.description, unit: l.item?.unit ?? 'each',
          quantity: l.quantity, unitPriceCents: l.item && l.item.vendorId === vendorId ? l.item.unitPriceCents : Math.max(1, l.estUnitCents),
        })),
      },
      { db: tx },
    );
    await tx.purchaseRequest.update({ where: { id }, data: { status: 'CONVERTED', purchaseOrderId: po.id } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'PurchaseRequest', entityId: id, summary: `${r.requestNumber} converted to ${po.poNumber}` });
    return po;
  });
}
