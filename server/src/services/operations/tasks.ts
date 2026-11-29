import type { opsTaskActionSchema, opsTaskCreateSchema, opsTaskListQuerySchema, opsTaskUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { stampFor } from './checklists';
import { nextNumber, peopleMap, ref, requireActiveEmployee, type PeopleMap } from './people';
import { taskTransition } from './workflow';

type TaskRow = Awaited<ReturnType<typeof prisma.opsTask.findFirstOrThrow>>;
const OPEN = ['OPEN', 'IN_PROGRESS'];

export function taskView(t: TaskRow, people: PeopleMap, today: string) {
  const due = toIsoDay(t.dueDate);
  const open = OPEN.includes(t.status);
  return {
    id: t.id, number: t.number, title: t.title, description: t.description, status: t.status, priority: t.priority, dueDate: due,
    isOverdue: open && due < today, daysOverdue: open && due < today ? daysBetween(due, today) : 0,
    assignedTo: ref(people, t.assignedToId), createdBy: ref(people, t.createdById),
    startedAt: t.startedAt?.toISOString() ?? null, completedBy: ref(people, t.completedById), completedAt: t.completedAt?.toISOString() ?? null,
    completionNote: t.completionNote, source: t.source, sourceId: t.sourceId, createdAt: t.createdAt.toISOString(),
  };
}

export async function nextTaskNumber(db: Db, companyId: string) {
  const rows = await db.opsTask.findMany({ where: { companyId }, select: { number: true } });
  return nextNumber('OT', rows.map((r) => r.number));
}

export async function listTasks(companyId: string, today: string, filter: z.infer<typeof opsTaskListQuerySchema>) {
  const [rows, people] = await Promise.all([
    prisma.opsTask.findMany({
      where: {
        companyId,
        ...(filter.status === 'OUTSTANDING' ? { status: { in: OPEN } } : filter.status ? { status: filter.status } : {}),
        ...(filter.assignedToId && { assignedToId: filter.assignedToId }),
        ...(filter.overdue && { status: { in: OPEN }, dueDate: { lt: fromIsoDay(today) } }),
      },
      orderBy: [{ dueDate: 'asc' }, { number: 'asc' }],
    }),
    peopleMap(prisma, companyId),
  ]);
  return rows.map((t) => taskView(t, people, today));
}

export async function getTask(companyId: string, id: string, today: string) {
  const t = await prisma.opsTask.findFirst({ where: { id, companyId } });
  if (!t) throw AppError.notFound('Task not found');
  const [people, history] = await Promise.all([
    peopleMap(prisma, companyId),
    prisma.auditLog.findMany({ where: { companyId, entityType: 'OpsTask', entityId: id }, orderBy: { createdAt: 'asc' } }),
  ]);
  return { ...taskView(t, people, today), history: history.map((h) => ({ at: h.createdAt.toISOString(), summary: h.summary ?? h.action })) };
}

export async function createTask(
  db: Db, ctx: AccountingContext,
  input: z.infer<typeof opsTaskCreateSchema> & { source?: string; sourceId?: string | null; createdById?: string | null },
) {
  if (input.assignedToId) await requireActiveEmployee(db, ctx.companyId, input.assignedToId, 'Assignee');
  const task = await db.opsTask.create({
    data: {
      companyId: ctx.companyId, number: await nextTaskNumber(db, ctx.companyId), title: input.title, description: input.description ?? null,
      assignedToId: input.assignedToId ?? null, createdById: input.createdById ?? null, dueDate: fromIsoDay(input.dueDate), priority: input.priority,
      source: input.source ?? 'MANUAL', sourceId: input.sourceId ?? null,
    },
  });
  await audit(db, ctx, { action: 'CREATE', entityType: 'OpsTask', entityId: task.id, summary: `Created ${task.number}: ${task.title}` });
  return task;
}

export async function updateTask(ctx: AccountingContext, id: string, input: z.infer<typeof opsTaskUpdateSchema>) {
  const t = await prisma.opsTask.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Task not found');
  if (!OPEN.includes(t.status)) throw conflict(`${t.number} is ${t.status.toLowerCase()}; reopen it to make changes`);
  if (input.assignedToId) await requireActiveEmployee(prisma, ctx.companyId, input.assignedToId, 'Assignee');
  const updated = await prisma.opsTask.update({
    where: { id },
    data: {
      ...(input.title && { title: input.title }), ...(input.description !== undefined && { description: input.description }),
      ...(input.assignedToId !== undefined && { assignedToId: input.assignedToId }), ...(input.dueDate && { dueDate: fromIsoDay(input.dueDate) }),
      ...(input.priority && { priority: input.priority }),
    },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'OpsTask', entityId: id, summary: `Updated ${t.number}`, changes: input });
  return updated;
}

/** Start, complete, cancel or reopen. Completing records who did it and when. */
export async function actOnTask(ctx: AccountingContext, id: string, input: z.infer<typeof opsTaskActionSchema>) {
  const t = await prisma.opsTask.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Task not found');
  const to = taskTransition(t.status, input.action);
  if (!to) throw conflict(`Can't ${input.action} a task that is ${t.status.toLowerCase().replace('_', ' ')}`);
  const actor = await requireActiveEmployee(prisma, ctx.companyId, input.actorEmployeeId);
  const now = stampFor(ctx.businessDate);
  const data =
    input.action === 'start' ? { status: to, startedAt: now, assignedToId: t.assignedToId ?? actor.id }
    : input.action === 'complete' ? { status: to, completedById: actor.id, completedAt: now, completionNote: input.note ?? null }
    : input.action === 'reopen' ? { status: to, completedById: null, completedAt: null, completionNote: null, startedAt: null }
    : { status: to, completionNote: input.note ?? null };
  const updated = await prisma.opsTask.update({ where: { id }, data });
  const verb = { start: 'started', complete: 'completed', cancel: 'cancelled', reopen: 'reopened' }[input.action];
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'OpsTask', entityId: id, summary: `${actor.preferredName ?? actor.firstName} ${verb} ${t.number}${input.note ? `: ${input.note}` : ''}` });
  return updated;
}
