import { MAINTENANCE_OPEN_STATUSES, maintenanceCompleteSchema, maintenanceCreateSchema, maintenanceTransitionSchema, maintenanceUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { postEntry } from '../accounting/posting';
import { nextNumber, peopleMap, ref, requireActiveEmployee, requireApprover } from '../operations/people';
import { maintenanceMoves, maintenanceTransition } from '../operations/workflow';
import { draftVendorBill } from './register';
import type { Db } from '../accounting/context';

const OPEN: readonly string[] = MAINTENANCE_OPEN_STATUSES;
/** Statuses where the work itself is done (resolved, possibly awaiting manager close-out). */
const DONE = ['RESOLVED', 'CLOSED'];

async function nextRequestNumber(db: Db, companyId: string) {
  const rows = await db.maintenanceTask.findMany({ where: { companyId }, select: { requestNumber: true } });
  return nextNumber('MR', rows.map((r) => r.requestNumber));
}
const RECURRENCE_MONTHS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUAL: 6, ANNUAL: 12 };
const REPAIR_CODE = '6400';

/** Same day n months later, clamped to the month's end (Nov 30 + 3 months → Feb 28). */
function addMonthsIso(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return toIsoDay(first);
}

export async function listMaintenance(companyId: string, today: string, filter: { type?: string; status?: string; assetId?: string }) {
  const tasks = await prisma.maintenanceTask.findMany({
    where: {
      companyId, ...(filter.type && { type: filter.type }), ...(filter.assetId && { assetId: filter.assetId }),
      ...(filter.status === 'OUTSTANDING' ? { status: { in: [...OPEN] } } : filter.status === 'DONE' ? { status: { in: DONE } } : filter.status ? { status: filter.status } : {}),
    },
    include: { asset: true, vendor: true },
    orderBy: [{ dueDate: 'desc' }],
  });
  const people = await peopleMap(prisma, companyId);
  return tasks.map((t) => {
    const due = toIsoDay(t.dueDate);
    const open = OPEN.includes(t.status);
    return {
      id: t.id, requestNumber: t.requestNumber, type: t.type, title: t.title, status: t.status, priority: t.priority, dueDate: due,
      isOverdue: open && due < today, daysOverdue: open && due < today ? daysBetween(due, today) : 0,
      reportedOn: t.reportedOn ? toIsoDay(t.reportedOn) : null, requestedBy: ref(people, t.requestedById), assignedTo: ref(people, t.assignedEmployeeId),
      statusNote: t.statusNote,
      completedOn: t.completedOn ? toIsoDay(t.completedOn) : null, costCents: t.costCents, costMethod: t.costMethod,
      claimStatus: t.claimStatus, inspectionResult: t.inspectionResult, recurrence: t.recurrence,
      asset: t.asset ? { id: t.asset.id, assetTag: t.asset.assetTag, name: t.asset.name } : null,
      vendor: t.vendor ? { id: t.vendor.id, name: t.vendor.name } : null,
    };
  });
}

export async function getMaintenance(companyId: string, id: string, today: string) {
  const t = await prisma.maintenanceTask.findFirst({ where: { id, companyId }, include: { asset: true, vendor: true } });
  if (!t) throw AppError.notFound('Maintenance record not found');
  const [people, bill, entry, followUps, followUpOf, history, incidents] = await Promise.all([
    peopleMap(prisma, companyId),
    t.billId ? prisma.vendorBill.findUnique({ where: { id: t.billId } }) : null,
    t.journalEntryId ? prisma.journalEntry.findUnique({ where: { id: t.journalEntryId } }) : null,
    prisma.maintenanceTask.findMany({ where: { followUpOfId: id }, select: { id: true, title: true, status: true, dueDate: true } }),
    t.followUpOfId ? prisma.maintenanceTask.findUnique({ where: { id: t.followUpOfId }, select: { id: true, title: true } }) : null,
    prisma.auditLog.findMany({ where: { companyId, entityType: 'MaintenanceTask', entityId: id }, orderBy: { createdAt: 'asc' } }),
    prisma.incident.findMany({ where: { companyId, maintenanceTaskId: id }, select: { id: true, number: true, title: true, status: true } }),
  ]);
  const due = toIsoDay(t.dueDate);
  const warranty = t.asset?.warrantyExpiresOn ? toIsoDay(t.asset.warrantyExpiresOn) : null;
  return {
    id: t.id, requestNumber: t.requestNumber, type: t.type, title: t.title, description: t.description, status: t.status, priority: t.priority, dueDate: due,
    isOverdue: OPEN.includes(t.status) && due < today, recurrence: t.recurrence, statusNote: t.statusNote,
    reportedOn: t.reportedOn ? toIsoDay(t.reportedOn) : null, requestedBy: ref(people, t.requestedById), assignedTo: ref(people, t.assignedEmployeeId),
    completedOn: t.completedOn ? toIsoDay(t.completedOn) : null, resolution: t.resolution,
    resolvedOn: t.resolvedOn ? toIsoDay(t.resolvedOn) : null, closedOn: t.closedOn ? toIsoDay(t.closedOn) : null, closedBy: ref(people, t.closedById),
    moves: maintenanceMoves(t.status),
    history: history.map((h) => ({ at: h.createdAt.toISOString(), summary: h.summary ?? h.action })),
    incidents,
    costCents: t.costCents, costMethod: t.costMethod, inspectionResult: t.inspectionResult,
    claimStatus: t.claimStatus, claimRef: t.claimRef, recoveredCents: t.recoveredCents,
    asset: t.asset ? { id: t.asset.id, assetTag: t.asset.assetTag, name: t.asset.name, status: t.asset.status, warrantyExpiresOn: warranty, warrantyActive: warranty ? warranty >= today : false } : null,
    vendor: t.vendor ? { id: t.vendor.id, name: t.vendor.name } : null,
    bill: bill ? { id: bill.id, billNumber: bill.billNumber, status: bill.status, amountCents: bill.amountCents } : null,
    entry: entry ? { id: entry.id, entryNumber: entry.entryNumber } : null,
    followUps: followUps.map((f) => ({ ...f, dueDate: toIsoDay(f.dueDate) })),
    followUpOf,
  };
}

export async function createMaintenance(ctx: AccountingContext, input: z.infer<typeof maintenanceCreateSchema>, followUpOfId?: string) {
  return prisma.$transaction(async (tx) => {
    const asset = input.assetId ? await tx.asset.findFirst({ where: { id: input.assetId, companyId: ctx.companyId } }) : null;
    if (input.assetId && !asset) throw AppError.badRequest('Asset not found');
    if (input.vendorId && !(await tx.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } }))) throw AppError.badRequest('Vendor not found');
    if (input.assignedEmployeeId) await requireActiveEmployee(tx, ctx.companyId, input.assignedEmployeeId, 'Technician');
    if (input.requestedById) await requireActiveEmployee(tx, ctx.companyId, input.requestedById, 'Reporter');
    if (input.type === 'WARRANTY_CLAIM') {
      if (!asset) throw AppError.badRequest('A warranty claim needs an asset');
      const exp = asset.warrantyExpiresOn ? toIsoDay(asset.warrantyExpiresOn) : null;
      if (!exp) throw conflict(`${asset.assetTag} has no warranty on record`);
      if (exp < ctx.businessDate) throw conflict(`${asset.assetTag}'s warranty expired on ${exp}. Log this as a repair instead.`);
    }
    const task = await tx.maintenanceTask.create({
      data: {
        companyId: ctx.companyId, type: input.type, title: input.title, description: input.description ?? null, assetId: asset?.id ?? null,
        requestNumber: await nextRequestNumber(tx, ctx.companyId), assignedEmployeeId: input.assignedEmployeeId ?? null,
        vendorId: input.vendorId ?? null, priority: input.priority, status: input.vendorId || input.assignedEmployeeId ? 'ASSIGNED' : 'OPEN',
        dueDate: fromIsoDay(input.dueDate), recurrence: input.recurrence ?? null,
        requestedById: input.requestedById ?? null, reportedOn: fromIsoDay(ctx.businessDate), followUpOfId: followUpOfId ?? null,
        ...(input.type === 'WARRANTY_CLAIM' && { claimStatus: 'FILED', claimRef: input.claimRef ?? null }),
      },
    });
    if (asset && input.assetDown && asset.status === 'IN_SERVICE') await tx.asset.update({ where: { id: asset.id }, data: { status: 'UNDER_REPAIR' } });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'MaintenanceTask', entityId: task.id, summary: `Logged ${input.type.toLowerCase().replace('_', ' ')}: ${input.title}` });
    return task;
  });
}

export async function updateMaintenance(ctx: AccountingContext, id: string, input: z.infer<typeof maintenanceUpdateSchema>) {
  const t = await prisma.maintenanceTask.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Maintenance record not found');
  if (!OPEN.includes(t.status)) throw conflict(`This ${t.type.toLowerCase().replace('_', ' ')} is ${t.status.toLowerCase()}`);
  const updated = await prisma.maintenanceTask.update({
    where: { id },
    data: {
      ...(input.title && { title: input.title }), ...(input.description !== undefined && { description: input.description }),
      ...(input.vendorId !== undefined && { vendorId: input.vendorId }), ...(input.priority && { priority: input.priority }),
      ...(input.dueDate && { dueDate: fromIsoDay(input.dueDate) }),
      ...(input.assignedEmployeeId !== undefined && { assignedEmployeeId: input.assignedEmployeeId }),
      // Naming a provider on an unassigned request assigns it.
      ...(t.status === 'OPEN' && (input.vendorId || input.assignedEmployeeId) && { status: 'ASSIGNED' }),
      ...(input.claimStatus && { claimStatus: input.claimStatus }), ...(input.claimRef !== undefined && { claimRef: input.claimRef }),
    },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'MaintenanceTask', entityId: id, summary: `Updated ${t.title}`, changes: input });
  return updated;
}

/**
 * Completes a task and records its cost in Finance: a draft vendor bill to 6400 for the service
 * provider, a card charge (Dr 6400 / Cr 2050), or nothing when warranty covers it.
 */
export async function completeMaintenance(ctx: AccountingContext, id: string, input: z.infer<typeof maintenanceCompleteSchema>) {
  if (input.completedOn > ctx.businessDate) throw AppError.badRequest('Completion date cannot be in the future');
  return prisma.$transaction(async (tx) => {
    const t = await tx.maintenanceTask.findFirst({ where: { id, companyId: ctx.companyId }, include: { asset: true } });
    if (!t) throw AppError.notFound('Maintenance record not found');
    const move = maintenanceTransition(t.status, 'resolve');
    if (!move.ok) throw conflict(move.error);
    if (t.type === 'INSPECTION' && !input.inspectionResult) throw AppError.badRequest('Record the inspection result');
    const warrantyEnd = t.asset?.warrantyExpiresOn ? toIsoDay(t.asset.warrantyExpiresOn) : null;
    if (input.costMethod === 'WARRANTY' && (!warrantyEnd || warrantyEnd < input.completedOn) && t.type !== 'WARRANTY_CLAIM') {
      throw conflict(t.asset ? `${t.asset.assetTag} is not under warranty${warrantyEnd ? ` (expired ${warrantyEnd})` : ''}` : 'Warranty work needs an asset under warranty');
    }
    if (t.type === 'WARRANTY_CLAIM' && input.claimStatus === 'DENIED' && input.costMethod === 'WARRANTY') throw conflict('The claim was denied, so the repair cost has to be recorded (vendor bill or card)');

    const cost = ['VENDOR_BILL', 'CARD'].includes(input.costMethod) ? input.costCents : 0;
    if (cost && (t.billId || t.journalEntryId)) throw conflict('A cost is already recorded on this request. Log a new request for the additional repair.');
    const keep = { billId: t.billId, journalEntryId: t.journalEntryId, costCents: t.costCents, costMethod: t.costMethod };
    const memo = `${t.title}${t.asset ? ` (${t.asset.assetTag})` : ''}`;
    let billId: string | null = keep.billId;
    let journalEntryId: string | null = keep.journalEntryId;
    if (input.costMethod === 'VENDOR_BILL') {
      if (!t.vendorId) throw AppError.badRequest('Set the service provider before recording a vendor invoice');
      billId = (await draftVendorBill(tx, ctx, { vendorId: t.vendorId, billNumber: input.billNumber, description: memo, issueDate: input.completedOn, accountCode: REPAIR_CODE, amountCents: cost })).id;
    } else if (input.costMethod === 'CARD') {
      const [repairs, card] = await Promise.all([
        tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: REPAIR_CODE } }),
        tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '2050' } }),
      ]);
      journalEntryId = (await postEntry(tx, ctx, {
        date: input.completedOn, memo: `Repairs & maintenance – ${memo}`, reference: 'MAINT', source: 'MANUAL',
        lines: [{ accountId: repairs.id, debitCents: cost, creditCents: 0, vendorId: t.vendorId }, { accountId: card.id, debitCents: 0, creditCents: cost }],
      })).id;
    }
    const done = await tx.maintenanceTask.update({
      where: { id },
      data: {
        status: 'RESOLVED', completedOn: fromIsoDay(input.completedOn), resolvedOn: fromIsoDay(input.completedOn), statusNote: null, resolution: input.resolution,
        costCents: keep.billId || keep.journalEntryId ? keep.costCents : cost, costMethod: keep.billId || keep.journalEntryId ? keep.costMethod : input.costMethod,
        billId, journalEntryId, inspectionResult: input.inspectionResult ?? t.inspectionResult,
        ...(t.type === 'WARRANTY_CLAIM' && { claimStatus: input.claimStatus ?? 'APPROVED', recoveredCents: input.recoveredCents ?? null }),
      },
    });

    // A failed inspection opens a repair; a recurring task schedules its next occurrence.
    if (t.type === 'INSPECTION' && (input.inspectionResult === 'FAIL' || input.inspectionResult === 'NEEDS_ATTENTION')) {
      await tx.maintenanceTask.create({
        data: {
          companyId: ctx.companyId, type: 'REPAIR', title: `Follow-up: ${t.title}`, description: `Inspection ${input.inspectionResult.toLowerCase().replace('_', ' ')}: ${input.resolution}`,
          requestNumber: await nextRequestNumber(tx, ctx.companyId),
          assetId: t.assetId, vendorId: t.vendorId, priority: input.inspectionResult === 'FAIL' ? 'HIGH' : 'MEDIUM', status: t.vendorId ? 'ASSIGNED' : 'OPEN',
          dueDate: fromIsoDay(addDays(input.completedOn, input.inspectionResult === 'FAIL' ? 7 : 30)), reportedOn: fromIsoDay(input.completedOn), followUpOfId: id,
        },
      });
    }
    if (t.recurrence && RECURRENCE_MONTHS[t.recurrence]) {
      await tx.maintenanceTask.create({
        data: {
          companyId: ctx.companyId, type: t.type, title: t.title, description: t.description, assetId: t.assetId, vendorId: t.vendorId, priority: t.priority,
          requestNumber: await nextRequestNumber(tx, ctx.companyId), assignedEmployeeId: t.assignedEmployeeId,
          status: t.vendorId || t.assignedEmployeeId ? 'ASSIGNED' : 'OPEN', recurrence: t.recurrence, dueDate: fromIsoDay(addMonthsIso(toIsoDay(t.dueDate), RECURRENCE_MONTHS[t.recurrence]!)), reportedOn: fromIsoDay(input.completedOn),
        },
      });
    }
    if (t.asset?.status === 'UNDER_REPAIR') {
      const stillOpen = await tx.maintenanceTask.count({ where: { assetId: t.assetId, status: { in: [...OPEN] }, type: { in: ['REPAIR', 'WARRANTY_CLAIM', 'REQUEST'] } } });
      if (!stillOpen) await tx.asset.update({ where: { id: t.asset.id }, data: { status: 'IN_SERVICE' } });
    }
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'MaintenanceTask', entityId: id, summary: `Resolved ${t.title}${cost ? ` ($${(cost / 100).toFixed(2)}, ${input.costMethod.toLowerCase().replace('_', ' ')})` : ''}` });
    return done;
  });
}

/** Alias: resolving is the step that records what was done and what it cost. */
export const resolveMaintenance = completeMaintenance;

/**
 * Workflow moves other than resolve: assign, start, waiting for parts, close (manager confirms the fix),
 * reopen (the fix didn't hold) and cancel. Every move is audited so the record shows its history.
 */
export async function transitionMaintenance(ctx: AccountingContext, id: string, input: z.infer<typeof maintenanceTransitionSchema>) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.maintenanceTask.findFirst({ where: { id, companyId: ctx.companyId }, include: { vendor: true } });
    if (!t) throw AppError.notFound('Maintenance record not found');
    const move = maintenanceTransition(t.status, input.action);
    if (!move.ok) throw conflict(move.error);
    const data: Record<string, unknown> = { status: move.to };
    let summary = '';
    switch (input.action) {
      case 'assign': {
        const vendor = input.vendorId ? await tx.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } }) : null;
        if (input.vendorId && !vendor) throw AppError.badRequest('Vendor not found');
        const tech = input.assignedEmployeeId ? await requireActiveEmployee(tx, ctx.companyId, input.assignedEmployeeId, 'Technician') : null;
        data.vendorId = vendor?.id ?? null;
        data.assignedEmployeeId = tech?.id ?? null;
        summary = `Assigned to ${[vendor?.name, tech && `${tech.preferredName ?? tech.firstName} ${tech.lastName}`].filter(Boolean).join(' and ')}`;
        break;
      }
      case 'start':
        if (!t.vendorId && !t.assignedEmployeeId) throw conflict('Assign a technician or vendor before starting work');
        data.statusNote = null;
        summary = 'Work started';
        break;
      case 'waitingParts':
        data.statusNote = input.note;
        summary = `Waiting for parts: ${input.note}`;
        break;
      case 'close': {
        if (!input.actorEmployeeId) throw AppError.badRequest('Say who is closing the request');
        const mgr = await requireApprover(tx, ctx.companyId, input.actorEmployeeId, 'close maintenance requests');
        data.closedOn = fromIsoDay(ctx.businessDate);
        data.closedById = mgr.id;
        summary = `Closed by ${mgr.preferredName ?? mgr.firstName} ${mgr.lastName}${input.note ? `: ${input.note}` : ''}`;
        break;
      }
      case 'reopen':
        // The original cost stays recorded on the request.
        data.status = t.vendorId || t.assignedEmployeeId ? 'IN_PROGRESS' : 'OPEN';
        data.resolvedOn = null;
        data.statusNote = input.note ?? null;
        summary = `Reopened${input.note ? `: ${input.note}` : ''}`;
        break;
      case 'cancel':
        data.statusNote = input.note ?? null;
        summary = `Cancelled${input.note ? `: ${input.note}` : ''}`;
        break;
    }
    const updated = await tx.maintenanceTask.update({ where: { id }, data });
    if (input.action === 'cancel' && t.assetId) {
      const asset = await tx.asset.findUnique({ where: { id: t.assetId } });
      if (asset?.status === 'UNDER_REPAIR') {
        const stillOpen = await tx.maintenanceTask.count({ where: { assetId: t.assetId, status: { in: [...OPEN] }, type: { in: ['REPAIR', 'WARRANTY_CLAIM', 'REQUEST'] } } });
        if (!stillOpen) await tx.asset.update({ where: { id: asset.id }, data: { status: 'IN_SERVICE' } });
      }
    }
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'MaintenanceTask', entityId: id, summary });
    return updated;
  });
}
