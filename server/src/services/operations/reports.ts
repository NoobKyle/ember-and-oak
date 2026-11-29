import type { dailyReportNotesSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, type AccountingContext } from '../accounting/context';
import { MAINTENANCE_OPEN_STATUSES } from '@ember/shared';
import { equipmentStatus, listRuns, stampFor } from './checklists';
import { peopleMap, ref, requireApprover } from './people';
import { listIncidents } from './incidents';

const minutes = (start: number, end: number, brk: number) => Math.max(0, end - start - brk);

/**
 * The daily management report. Figures are computed from sales, the schedule, timesheets,
 * checklists, incidents, maintenance and tasks; only the manager's notes are stored.
 */
export async function dailyReport(companyId: string, date: string, today: string) {
  if (date > today) throw AppError.badRequest('That day hasn’t happened yet');
  const d = fromIsoDay(date);
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(`${date}T23:59:59.999Z`);
  const [sales, shifts, time, runs, incidents, maintOpened, maintResolved, tasksDone, tasksDue, note, people] = await Promise.all([
    prisma.dailySales.findUnique({ where: { companyId_date: { companyId, date: d } } }),
    prisma.shift.findMany({ where: { companyId, date: d }, include: { employee: true } }),
    prisma.timeEntry.findMany({ where: { companyId, date: d }, include: { employee: true } }),
    listRuns(companyId, date, today),
    prisma.incident.findMany({ where: { companyId, occurredAt: { gte: dayStart, lte: dayEnd } }, select: { id: true, number: true, title: true, severity: true, status: true } }),
    prisma.maintenanceTask.findMany({ where: { companyId, reportedOn: d }, select: { id: true, requestNumber: true, title: true, status: true, priority: true } }),
    prisma.maintenanceTask.findMany({ where: { companyId, resolvedOn: d }, select: { id: true, requestNumber: true, title: true, status: true, costCents: true } }),
    prisma.opsTask.findMany({ where: { companyId, completedAt: { gte: dayStart, lte: dayEnd } }, select: { id: true, number: true, title: true, completedById: true } }),
    prisma.opsTask.count({ where: { companyId, status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lte: d } } }),
    prisma.dailyReport.findUnique({ where: { companyId_date: { companyId, date: d } } }),
    peopleMap(prisma, companyId),
  ]);
  const scheduledMinutes = shifts.reduce((s, x) => s + minutes(x.startMinute, x.endMinute, x.breakMinutes), 0);
  // Actual labor: approved or pending timesheets if any, otherwise the schedule.
  const workedMinutes = time.length ? time.reduce((s, x) => s + minutes(x.clockIn, x.clockOut, x.breakMinutes), 0) : scheduledMinutes;
  const hourlyCost = (time.length ? time : shifts).reduce((s, x) => {
    const mins = 'clockIn' in x ? minutes(x.clockIn, x.clockOut, x.breakMinutes) : minutes(x.startMinute, x.endMinute, x.breakMinutes);
    return s + (x.employee.payType === 'HOURLY' ? Math.round((mins / 60) * x.employee.payRateCents) : 0);
  }, 0);
  const tempExceptions = await prisma.checklistRunItem.findMany({
    where: { outOfRange: true, run: { companyId, date: d } },
    include: { item: { include: { asset: { select: { assetTag: true, name: true } } } } },
  });
  return {
    date, isToday: date === today,
    sales: sales ? {
      netCents: sales.netCents, transactions: sales.transactions, averageTicketCents: sales.transactions ? Math.round(sales.netCents / sales.transactions) : 0,
      beverageCents: sales.beverageCents, foodCents: sales.foodCents, retailCents: sales.retailCents, discountCents: sales.discountCents,
      cashCents: sales.cashCents, cardCents: sales.cardCents,
    } : null,
    labor: {
      scheduledHours: Math.round(scheduledMinutes / 6) / 10, workedHours: Math.round(workedMinutes / 6) / 10, hourlyCostCents: hourlyCost,
      laborPercent: sales?.netCents ? Math.round((hourlyCost / sales.netCents) * 1000) / 10 : null,
      staff: shifts.map((s) => ({ employee: ref(people, s.employeeId), start: s.startMinute, end: s.endMinute, station: s.station })).sort((a, b) => a.start - b.start),
    },
    checklists: runs.map((r) => ({ id: r.id, name: r.template.name, status: r.status, percent: r.progress.percent, completedBy: r.completedBy, completedAt: r.completedAt })),
    temperatureExceptions: tempExceptions.map((t) => ({ label: t.item.label, value: t.value, unit: t.item.unit, asset: t.item.asset, note: t.note })),
    incidents, maintenanceOpened: maintOpened, maintenanceResolved: maintResolved,
    tasksCompleted: tasksDone.map((t) => ({ ...t, completedBy: ref(people, t.completedById) })), tasksOutstanding: tasksDue,
    notes: note ? { manager: ref(people, note.managerId), notes: note.notes, issues: note.issues, submittedAt: note.submittedAt?.toISOString() ?? null } : null,
    previous: addDays(date, -1), next: date < today ? addDays(date, 1) : null,
  };
}

export async function saveDailyNotes(ctx: AccountingContext, date: string, input: z.infer<typeof dailyReportNotesSchema>) {
  if (date > ctx.businessDate) throw AppError.badRequest('That day hasn’t happened yet');
  const mgr = await requireApprover(prisma, ctx.companyId, input.managerId, 'sign the daily report');
  const d = fromIsoDay(date);
  const data = { managerId: mgr.id, notes: input.notes ?? null, issues: input.issues ?? null, ...(input.submit && { submittedAt: stampFor(ctx.businessDate) }) };
  await prisma.dailyReport.upsert({ where: { companyId_date: { companyId: ctx.companyId, date: d } }, create: { companyId: ctx.companyId, date: d, ...data }, update: data });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'DailyReport', entityId: date, summary: `${mgr.firstName} ${input.submit ? 'submitted' : 'saved'} the daily report for ${date}` });
  return dailyReport(ctx.companyId, date, ctx.businessDate);
}

/** The operations dashboard. */
export async function operationsOverview(companyId: string, today: string) {
  const t = fromIsoDay(today);
  const weekAgo = addDays(today, -6);
  const [openTasks, overdueTasks, maintenance, equipment, todayRuns, weekRuns, incidents, sopsDue, inspections] = await Promise.all([
    prisma.opsTask.count({ where: { companyId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    prisma.opsTask.count({ where: { companyId, status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lt: t } } }),
    prisma.maintenanceTask.findMany({ where: { companyId, status: { in: [...MAINTENANCE_OPEN_STATUSES, 'RESOLVED'] } }, select: { status: true, dueDate: true, priority: true } }),
    equipmentStatus(companyId, today),
    listRuns(companyId, today, today),
    prisma.checklistRun.findMany({ where: { companyId, date: { gte: fromIsoDay(weekAgo), lte: t } }, select: { date: true, status: true, completedAt: true } }),
    listIncidents(companyId, {}),
    prisma.sop.count({ where: { companyId, status: 'APPROVED', nextReviewOn: { lt: t } } }),
    prisma.maintenanceTask.findMany({ where: { companyId, type: 'INSPECTION' }, orderBy: { dueDate: 'asc' }, include: { asset: { select: { assetTag: true } } } }),
  ]);
  const byStatus: Record<string, number> = {};
  for (const m of maintenance) byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
  const outstanding = maintenance.filter((m) => (MAINTENANCE_OPEN_STATUSES as readonly string[]).includes(m.status));
  const days = new Map<string, { date: string; total: number; completed: number }>();
  for (let i = 0; i < 7; i++) { const d = addDays(weekAgo, i); days.set(d, { date: d, total: 0, completed: 0 }); }
  for (const r of weekRuns) {
    const row = days.get(toIsoDay(r.date));
    if (!row) continue;
    row.total++;
    if (r.completedAt) row.completed++;
  }
  const weekTotal = [...days.values()].reduce((s, d) => s + d.total, 0);
  const weekDone = [...days.values()].reduce((s, d) => s + d.completed, 0);
  const openIncidents = incidents.filter((i) => i.status !== 'CLOSED');
  return {
    tasks: { open: openTasks, overdue: overdueTasks },
    maintenance: {
      outstanding: outstanding.length, overdue: outstanding.filter((m) => toIsoDay(m.dueDate) < today).length,
      highPriority: outstanding.filter((m) => m.priority === 'HIGH').length, byStatus,
    },
    equipment: { readings: equipment, outOfRange: equipment.filter((e) => e.outOfRange).length },
    inspections: inspections.filter((m) => (MAINTENANCE_OPEN_STATUSES as readonly string[]).includes(m.status) || toIsoDay(m.dueDate) > addDays(today, -365)).map((m) => ({
      id: m.id, title: m.title, status: m.status, dueDate: toIsoDay(m.dueDate), result: m.inspectionResult, asset: m.asset?.assetTag ?? null,
      completedOn: m.completedOn ? toIsoDay(m.completedOn) : null, isOverdue: (MAINTENANCE_OPEN_STATUSES as readonly string[]).includes(m.status) && toIsoDay(m.dueDate) < today,
    })),
    checklists: {
      today: todayRuns.map((r) => ({ id: r.id, name: r.template.name, kind: r.template.kind, status: r.status, percent: r.progress.percent, assignedTo: r.assignedTo, completedBy: r.completedBy, completedAt: r.completedAt, outOfRange: r.progress.outOfRange })),
      completedToday: todayRuns.filter((r) => r.status === 'COMPLETED').length,
      week: [...days.values()], weekRate: weekTotal ? Math.round((weekDone / weekTotal) * 100) : null,
    },
    incidents: { open: openIncidents.length, highOpen: openIncidents.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length, recent: incidents.slice(0, 5) },
    sops: { reviewsOverdue: sopsDue },
  };
}

/** An employee's operations footprint: open tasks, recent sign-offs, incidents and certifications. */
export async function employeeOperations(companyId: string, employeeId: string, today: string) {
  const since = fromIsoDay(addDays(today, -30));
  const [tasks, checklists, items, incidents, certs] = await Promise.all([
    prisma.opsTask.findMany({ where: { companyId, assignedToId: employeeId, status: { in: ['OPEN', 'IN_PROGRESS'] } }, orderBy: { dueDate: 'asc' } }),
    prisma.checklistRun.count({ where: { companyId, completedById: employeeId, completedAt: { gte: since } } }),
    prisma.checklistRunItem.count({ where: { completedById: employeeId, completedAt: { gte: since }, run: { companyId } } }),
    prisma.incident.findMany({ where: { companyId, OR: [{ reportedById: employeeId }, { people: { some: { employeeId } } }] }, orderBy: { occurredAt: 'desc' }, take: 6 }),
    prisma.legalRecord.findMany({ where: { companyId, employeeId, status: { in: ['ACTIVE', 'PENDING'] } }, orderBy: { expiresOn: 'asc' } }),
  ]);
  return {
    openTasks: tasks.map((t) => ({ id: t.id, number: t.number, title: t.title, dueDate: toIsoDay(t.dueDate), isOverdue: toIsoDay(t.dueDate) < today })),
    checklistsSignedOff30d: checklists, itemsCompleted30d: items,
    incidents: incidents.map((i) => ({ id: i.id, number: i.number, title: i.title, status: i.status, occurredAt: i.occurredAt.toISOString(), role: i.reportedById === employeeId ? 'Reported' : 'Involved' })),
    certifications: certs.map((c) => ({ id: c.id, title: c.title, type: c.type, expiresOn: c.expiresOn ? toIsoDay(c.expiresOn) : null, expiringSoon: Boolean(c.expiresOn && toIsoDay(c.expiresOn) <= addDays(today, c.renewalLeadDays)) })),
  };
}
