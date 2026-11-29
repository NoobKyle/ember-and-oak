import type { incidentCreateSchema, incidentListQuerySchema, incidentStatusSchema, incidentUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { createMaintenance } from '../assets/maintenance';
import { nextNumber, peopleMap, ref, requireActiveEmployee, requireApprover } from './people';
import { createTask } from './tasks';
import { incidentCloseBlocker } from './workflow';

const SEVERITY_DAYS: Record<string, number> = { CRITICAL: 1, HIGH: 3, MEDIUM: 7, LOW: 14 };

export async function listIncidents(companyId: string, filter: z.infer<typeof incidentListQuerySchema>) {
  const [rows, people] = await Promise.all([
    prisma.incident.findMany({
      where: {
        companyId,
        ...(filter.status === 'OUTSTANDING' ? { status: { not: 'CLOSED' } } : filter.status ? { status: filter.status } : {}),
        ...(filter.category && { category: filter.category }), ...(filter.severity && { severity: filter.severity }),
      },
      include: { people: true, asset: { select: { id: true, assetTag: true, name: true } } },
      orderBy: { occurredAt: 'desc' },
    }),
    peopleMap(prisma, companyId),
  ]);
  return rows.map((i) => ({
    id: i.id, number: i.number, title: i.title, occurredAt: i.occurredAt.toISOString(), category: i.category, severity: i.severity, status: i.status,
    location: i.location, reportedBy: ref(people, i.reportedById), asset: i.asset,
    peopleCount: i.people.length, injured: i.people.some((p) => p.injured), followUpDue: i.followUpDue ? toIsoDay(i.followUpDue) : null,
    closedOn: i.closedOn ? toIsoDay(i.closedOn) : null,
  }));
}

export async function getIncident(companyId: string, id: string, today: string) {
  const i = await prisma.incident.findFirst({ where: { id, companyId }, include: { people: true, asset: { select: { id: true, assetTag: true, name: true } } } });
  if (!i) throw AppError.notFound('Incident not found');
  const [people, task, maintenance, history] = await Promise.all([
    peopleMap(prisma, companyId),
    i.followUpTaskId ? prisma.opsTask.findUnique({ where: { id: i.followUpTaskId } }) : null,
    i.maintenanceTaskId ? prisma.maintenanceTask.findUnique({ where: { id: i.maintenanceTaskId }, select: { id: true, requestNumber: true, title: true, status: true } }) : null,
    prisma.auditLog.findMany({ where: { companyId, entityType: 'Incident', entityId: id }, orderBy: { createdAt: 'asc' } }),
  ]);
  const closeBlocker = i.status === 'CLOSED' ? null : incidentCloseBlocker({ correctiveAction: i.correctiveAction, followUpRequired: i.followUpRequired, followUpTaskStatus: task?.status ?? null });
  return {
    id: i.id, number: i.number, title: i.title, occurredAt: i.occurredAt.toISOString(), reportedOn: toIsoDay(i.reportedOn),
    category: i.category, severity: i.severity, status: i.status, location: i.location, description: i.description,
    immediateAction: i.immediateAction, rootCause: i.rootCause, correctiveAction: i.correctiveAction,
    followUpRequired: i.followUpRequired, followUpDue: i.followUpDue ? toIsoDay(i.followUpDue) : null,
    followUpTask: task ? { id: task.id, number: task.number, title: task.title, status: task.status, assignedTo: ref(people, task.assignedToId), dueDate: toIsoDay(task.dueDate), isOverdue: task.status !== 'DONE' && toIsoDay(task.dueDate) < today } : null,
    reportedBy: ref(people, i.reportedById), closedBy: ref(people, i.closedById), closedOn: i.closedOn ? toIsoDay(i.closedOn) : null,
    asset: i.asset, maintenance, insuranceNotified: i.insuranceNotified, closeBlocker,
    people: i.people.map((p) => ({ id: p.id, role: p.role, injured: p.injured, notes: p.notes, employee: ref(people, p.employeeId), name: p.employeeId ? ref(people, p.employeeId)?.name ?? p.name : p.name })),
    history: history.map((h) => ({ at: h.createdAt.toISOString(), summary: h.summary ?? h.action })),
  };
}

export async function createIncident(ctx: AccountingContext, input: z.infer<typeof incidentCreateSchema>) {
  const occurred = new Date(input.occurredAt.length === 16 ? `${input.occurredAt}:00.000Z` : input.occurredAt);
  if (Number.isNaN(occurred.getTime())) throw AppError.badRequest('Invalid date and time');
  if (toIsoDay(occurred) > ctx.businessDate) throw AppError.badRequest('An incident can’t be in the future');
  const reporter = await requireActiveEmployee(prisma, ctx.companyId, input.reportedById, 'Reporter');
  for (const p of input.people) if (p.employeeId) await requireActiveEmployee(prisma, ctx.companyId, p.employeeId, 'Person involved');
  const asset = input.assetId ? await prisma.asset.findFirst({ where: { id: input.assetId, companyId: ctx.companyId } }) : null;
  if (input.assetId && !asset) throw AppError.badRequest('Asset not found');
  if (input.openMaintenance && !asset) throw AppError.badRequest('Choose the equipment to open a maintenance request');

  const rows = await prisma.incident.findMany({ where: { companyId: ctx.companyId }, select: { number: true } });
  const number = nextNumber('INC', rows.map((r) => r.number));
  const incident = await prisma.incident.create({
    data: {
      companyId: ctx.companyId, number, occurredAt: occurred, reportedOn: fromIsoDay(ctx.businessDate), category: input.category, severity: input.severity,
      title: input.title, location: input.location ?? null, description: input.description, immediateAction: input.immediateAction ?? null,
      reportedById: reporter.id, assetId: asset?.id ?? null, insuranceNotified: input.insuranceNotified,
      status: input.severity === 'HIGH' || input.severity === 'CRITICAL' ? 'INVESTIGATING' : 'OPEN',
      people: { create: input.people.map((p) => ({ employeeId: p.employeeId ?? null, name: p.employeeId ? null : p.name ?? null, role: p.role, injured: p.injured, notes: p.notes ?? null })) },
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Incident', entityId: incident.id, summary: `${reporter.firstName} reported ${number}: ${input.title}` });
  if (input.openMaintenance && asset) {
    const task = await createMaintenance(ctx, {
      type: 'REPAIR', title: `${input.title}`, description: `Raised from incident ${number}. ${input.description}`, assetId: asset.id,
      priority: input.severity === 'LOW' ? 'MEDIUM' : 'HIGH', dueDate: addDays(ctx.businessDate, SEVERITY_DAYS[input.severity] ?? 7),
      requestedById: reporter.id, assetDown: input.severity === 'HIGH' || input.severity === 'CRITICAL',
    });
    await prisma.incident.update({ where: { id: incident.id }, data: { maintenanceTaskId: task.id } });
  }
  return incident;
}

/** Records the investigation. Naming a follow-up creates (or updates) an operational task for it. */
export async function updateIncident(ctx: AccountingContext, id: string, input: z.infer<typeof incidentUpdateSchema>) {
  const i = await prisma.incident.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!i) throw AppError.notFound('Incident not found');
  if (i.status === 'CLOSED') throw conflict(`${i.number} is closed; reopen it to make changes`);
  return prisma.$transaction(async (tx) => {
    let followUpTaskId = i.followUpTaskId;
    const followUp = input.followUpRequired !== undefined ? input.followUpRequired : i.followUpRequired;
    if (followUp && input.followUpRequired && !i.followUpTaskId) {
      if (!input.followUpDue) throw AppError.badRequest('Set a due date for the follow-up');
      const task = await createTask(tx, ctx, {
        title: `Follow-up ${i.number}: ${input.followUpRequired}`.slice(0, 120), description: `From incident ${i.number} (${i.title}).`,
        assignedToId: input.followUpAssigneeId ?? null, dueDate: input.followUpDue, priority: i.severity === 'LOW' ? 'MEDIUM' : 'HIGH',
        source: 'INCIDENT', sourceId: i.id, createdById: i.reportedById,
      });
      followUpTaskId = task.id;
    } else if (i.followUpTaskId && (input.followUpDue || input.followUpAssigneeId)) {
      await tx.opsTask.update({ where: { id: i.followUpTaskId }, data: { ...(input.followUpDue && { dueDate: fromIsoDay(input.followUpDue) }), ...(input.followUpAssigneeId && { assignedToId: input.followUpAssigneeId }) } });
    }
    const updated = await tx.incident.update({
      where: { id },
      data: {
        ...(input.severity && { severity: input.severity }), ...(input.title && { title: input.title }), ...(input.description && { description: input.description }),
        ...(input.immediateAction !== undefined && { immediateAction: input.immediateAction }), ...(input.rootCause !== undefined && { rootCause: input.rootCause }),
        ...(input.correctiveAction !== undefined && { correctiveAction: input.correctiveAction }),
        ...(input.insuranceNotified !== undefined && { insuranceNotified: input.insuranceNotified }),
        ...(input.followUpRequired !== undefined && { followUpRequired: input.followUpRequired }),
        ...(input.followUpDue !== undefined && { followUpDue: input.followUpDue ? fromIsoDay(input.followUpDue) : null }),
        followUpTaskId,
        // Recording a corrective action moves an open investigation along.
        ...(input.correctiveAction && i.status !== 'ACTION_REQUIRED' && { status: 'ACTION_REQUIRED' }),
      },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Incident', entityId: id, summary: `Updated investigation for ${i.number}`, changes: input });
    return updated;
  });
}

export async function setIncidentStatus(ctx: AccountingContext, id: string, input: z.infer<typeof incidentStatusSchema>) {
  const i = await prisma.incident.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!i) throw AppError.notFound('Incident not found');
  if (i.status === input.status) throw conflict(`Already ${input.status.toLowerCase().replace('_', ' ')}`);
  let actor;
  if (input.status === 'CLOSED' || i.status === 'CLOSED') {
    actor = await requireApprover(prisma, ctx.companyId, input.actorEmployeeId, i.status === 'CLOSED' ? 'reopen incidents' : 'close incidents');
  } else actor = await requireActiveEmployee(prisma, ctx.companyId, input.actorEmployeeId);
  if (input.status === 'CLOSED') {
    const task = i.followUpTaskId ? await prisma.opsTask.findUnique({ where: { id: i.followUpTaskId } }) : null;
    const blocker = incidentCloseBlocker({ correctiveAction: i.correctiveAction, followUpRequired: i.followUpRequired, followUpTaskStatus: task?.status ?? null });
    if (blocker) throw conflict(blocker);
  }
  const updated = await prisma.incident.update({
    where: { id },
    data: { status: input.status, ...(input.status === 'CLOSED' ? { closedById: actor.id, closedOn: fromIsoDay(ctx.businessDate) } : { closedById: null, closedOn: null }) },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Incident', entityId: id, summary: `${actor.firstName} moved ${i.number} to ${input.status.toLowerCase().replace('_', ' ')}${input.note ? `: ${input.note}` : ''}` });
  return updated;
}
