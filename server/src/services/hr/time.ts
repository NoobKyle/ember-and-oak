import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { hourlyGross, splitOvertime, workedMinutes, workweekStart } from './payrollCalc';

/** Arriving more than this many minutes after the shift start counts as late. */
export const LATE_GRACE_MINUTES = 7;
const EARLY_LEAVE_GRACE_MINUTES = 15;

const dayRange = (from: string, to: string) => ({ gte: fromIsoDay(from), lte: new Date(`${to}T23:59:59.999Z`) });

function validateTimes(start: number, end: number, breakMinutes: number) {
  for (const v of [start, end, breakMinutes]) if (!Number.isInteger(v) || v < 0) throw AppError.badRequest('Times must be whole minutes');
  if (end > 24 * 60) throw AppError.badRequest('Shifts must end by midnight');
  if (end <= start) throw AppError.badRequest('End time must be after start time');
  if (breakMinutes >= end - start) throw AppError.badRequest('Break is longer than the shift');
}

async function activeEmployee(companyId: string, id: string) {
  const e = await prisma.employee.findFirst({ where: { id, companyId } });
  if (!e) throw AppError.notFound('Employee not found');
  if (e.status === 'TERMINATED') throw conflict(`${e.firstName} ${e.lastName} is no longer employed`);
  return e;
}

// ── Shifts ────────────────────────────────────────────────────────────────

export interface ShiftInput {
  employeeId: string;
  date: string;
  startMinute: number;
  endMinute: number;
  breakMinutes?: number;
  station?: string | null;
  notes?: string | null;
}

async function overlapping(employeeId: string, date: string, start: number, end: number, excludeId?: string) {
  return prisma.shift.findFirst({
    where: { employeeId, date: dayRange(date, date), startMinute: { lt: end }, endMinute: { gt: start }, ...(excludeId && { id: { not: excludeId } }) },
  });
}

async function leaveConflict(employeeId: string, date: string) {
  return prisma.leaveRequest.findFirst({ where: { employeeId, status: 'APPROVED', startDate: { lte: fromIsoDay(date) }, endDate: { gte: fromIsoDay(date) } } });
}

export async function weekSchedule(companyId: string, weekStart: string) {
  const start = workweekStart(weekStart);
  const end = addDays(start, 6);
  const [shifts, employees, leave] = await Promise.all([
    prisma.shift.findMany({ where: { companyId, date: dayRange(start, end) }, orderBy: [{ date: 'asc' }, { startMinute: 'asc' }] }),
    prisma.employee.findMany({ where: { companyId, status: { not: 'TERMINATED' }, payType: { not: 'OWNER_DRAW' } }, include: { department: true }, orderBy: { employeeNumber: 'asc' } }),
    prisma.leaveRequest.findMany({ where: { companyId, status: 'APPROVED', startDate: { lte: fromIsoDay(end) }, endDate: { gte: fromIsoDay(start) } } }),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const shiftMinutes = (s: { startMinute: number; endMinute: number; breakMinutes: number }) => s.endMinute - s.startMinute - s.breakMinutes;
  // Estimated labor: hourly staff at their rate; salaried are a fixed cost and excluded.
  const rate = new Map(employees.map((e) => [e.id, e.payType === 'HOURLY' ? e.payRateCents : 0]));
  return {
    weekStart: start,
    weekEnd: end,
    days,
    employees: employees.map((e) => {
      const mine = shifts.filter((s) => s.employeeId === e.id);
      const minutes = mine.reduce((t, s) => t + shiftMinutes(s), 0);
      return {
        id: e.id, name: `${e.preferredName ?? e.firstName} ${e.lastName}`, employeeNumber: e.employeeNumber, jobTitle: e.jobTitle,
        department: e.department?.name ?? null, status: e.status, payType: e.payType, flsaStatus: e.flsaStatus,
        scheduledMinutes: minutes, overtimeRisk: e.flsaStatus === 'NON_EXEMPT' && minutes > 40 * 60,
      };
    }),
    shifts: shifts.map((s) => ({
      id: s.id, employeeId: s.employeeId, date: toIsoDay(s.date), startMinute: s.startMinute, endMinute: s.endMinute,
      breakMinutes: s.breakMinutes, station: s.station, notes: s.notes, minutes: shiftMinutes(s),
    })),
    leave: leave.map((l) => ({ id: l.id, employeeId: l.employeeId, type: l.type, startDate: toIsoDay(l.startDate), endDate: toIsoDay(l.endDate) })),
    totals: {
      byDay: days.map((d) => shifts.filter((s) => toIsoDay(s.date) === d).reduce((t, s) => t + shiftMinutes(s), 0)),
      minutes: shifts.reduce((t, s) => t + shiftMinutes(s), 0),
      laborCostCents: shifts.reduce((t, s) => t + hourlyGross(rate.get(s.employeeId) ?? 0, shiftMinutes(s), 0), 0),
    },
  };
}

export async function createShift(ctx: AccountingContext, input: ShiftInput) {
  await activeEmployee(ctx.companyId, input.employeeId);
  validateTimes(input.startMinute, input.endMinute, input.breakMinutes ?? 0);
  if (await overlapping(input.employeeId, input.date, input.startMinute, input.endMinute)) throw conflict('This shift overlaps another shift for the same employee');
  const shift = await prisma.shift.create({
    data: { companyId: ctx.companyId, employeeId: input.employeeId, date: fromIsoDay(input.date), startMinute: input.startMinute, endMinute: input.endMinute, breakMinutes: input.breakMinutes ?? 0, station: input.station ?? null, notes: input.notes ?? null },
  });
  const leave = await leaveConflict(input.employeeId, input.date);
  return { shift, warning: leave ? `Employee has approved ${leave.type.toLowerCase()} leave that day` : null };
}

export async function updateShift(ctx: AccountingContext, id: string, input: Partial<ShiftInput>) {
  const s = await prisma.shift.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!s) throw AppError.notFound('Shift not found');
  const next = { employeeId: input.employeeId ?? s.employeeId, date: input.date ?? toIsoDay(s.date), startMinute: input.startMinute ?? s.startMinute, endMinute: input.endMinute ?? s.endMinute, breakMinutes: input.breakMinutes ?? s.breakMinutes };
  validateTimes(next.startMinute, next.endMinute, next.breakMinutes);
  if (await overlapping(next.employeeId, next.date, next.startMinute, next.endMinute, id)) throw conflict('This shift overlaps another shift for the same employee');
  return prisma.shift.update({ where: { id }, data: { ...next, date: fromIsoDay(next.date), station: input.station ?? s.station, notes: input.notes ?? s.notes } });
}

export async function deleteShift(ctx: AccountingContext, id: string) {
  const s = await prisma.shift.findFirst({ where: { id, companyId: ctx.companyId }, include: { timeEntries: true } });
  if (!s) throw AppError.notFound('Shift not found');
  if (s.timeEntries.length) throw conflict('This shift has clocked time; edit the timesheet instead');
  await prisma.shift.delete({ where: { id } });
}

/** Copies one week's shifts to another week, skipping overlaps and terminated staff. */
export async function copyWeek(ctx: AccountingContext, fromWeek: string, toWeek: string) {
  const from = workweekStart(fromWeek);
  const to = workweekStart(toWeek);
  if (from === to) throw AppError.badRequest('Choose a different target week');
  const source = await prisma.shift.findMany({ where: { companyId: ctx.companyId, date: dayRange(from, addDays(from, 6)), employee: { status: { not: 'TERMINATED' } } } });
  let created = 0;
  let skipped = 0;
  const offset = Math.round((fromIsoDay(to).getTime() - fromIsoDay(from).getTime()) / 86_400_000);
  for (const s of source) {
    const date = addDays(toIsoDay(s.date), offset);
    if (await overlapping(s.employeeId, date, s.startMinute, s.endMinute)) { skipped++; continue; }
    await prisma.shift.create({ data: { companyId: ctx.companyId, employeeId: s.employeeId, date: fromIsoDay(date), startMinute: s.startMinute, endMinute: s.endMinute, breakMinutes: s.breakMinutes, station: s.station } });
    created++;
  }
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Shift', entityId: to, summary: `Copied ${created} shifts from week of ${from} to ${to}` });
  return { created, skipped };
}

// ── Timesheets & attendance ───────────────────────────────────────────────

export type Attendance = 'ON_TIME' | 'LATE' | 'LEFT_EARLY' | 'ABSENT' | 'UNSCHEDULED' | 'ON_LEAVE' | 'UPCOMING';

export async function weekTimesheets(companyId: string, weekStart: string, today: string) {
  const start = workweekStart(weekStart);
  const end = addDays(start, 6);
  const [entries, shifts, employees, leave] = await Promise.all([
    prisma.timeEntry.findMany({ where: { companyId, date: dayRange(start, end) }, orderBy: [{ date: 'asc' }, { clockIn: 'asc' }] }),
    prisma.shift.findMany({ where: { companyId, date: dayRange(start, end) } }),
    prisma.employee.findMany({ where: { companyId, status: { not: 'TERMINATED' }, payType: 'HOURLY' }, orderBy: { employeeNumber: 'asc' } }),
    prisma.leaveRequest.findMany({ where: { companyId, status: 'APPROVED', startDate: { lte: fromIsoDay(end) }, endDate: { gte: fromIsoDay(start) } } }),
  ]);

  const rows = employees.map((e) => {
    const mine = entries.filter((t) => t.employeeId === e.id);
    const myShifts = shifts.filter((s) => s.employeeId === e.id);
    const onLeave = (day: string) => leave.some((l) => l.employeeId === e.id && toIsoDay(l.startDate) <= day && toIsoDay(l.endDate) >= day);

    const lines = mine.map((t) => {
      const shift = myShifts.find((s) => s.id === t.shiftId) ?? myShifts.find((s) => toIsoDay(s.date) === toIsoDay(t.date));
      let attendance: Attendance = 'UNSCHEDULED';
      if (shift) attendance = t.clockIn > shift.startMinute + LATE_GRACE_MINUTES ? 'LATE' : t.clockOut < shift.endMinute - EARLY_LEAVE_GRACE_MINUTES ? 'LEFT_EARLY' : 'ON_TIME';
      return {
        id: t.id, date: toIsoDay(t.date), clockIn: t.clockIn, clockOut: t.clockOut, breakMinutes: t.breakMinutes, minutes: workedMinutes(t),
        status: t.status, locked: Boolean(t.payrollRunId), notes: t.notes, attendance,
        shift: shift ? { id: shift.id, startMinute: shift.startMinute, endMinute: shift.endMinute } : null,
      };
    });
    // Scheduled shifts with no punch: absent (past), on leave, or still upcoming.
    const missed = myShifts
      .filter((s) => !mine.some((t) => t.shiftId === s.id || toIsoDay(t.date) === toIsoDay(s.date)))
      .map((s) => ({ date: toIsoDay(s.date), shiftId: s.id, startMinute: s.startMinute, endMinute: s.endMinute, attendance: (onLeave(toIsoDay(s.date)) ? 'ON_LEAVE' : toIsoDay(s.date) < today ? 'ABSENT' : 'UPCOMING') as Attendance }));

    const minutes = lines.reduce((s, l) => s + l.minutes, 0);
    const { overtimeMinutes } = splitOvertime(lines.map((l) => ({ date: l.date, minutes: l.minutes })), e.flsaStatus === 'EXEMPT');
    return {
      employee: { id: e.id, name: `${e.preferredName ?? e.firstName} ${e.lastName}`, employeeNumber: e.employeeNumber, payRateCents: e.payRateCents, flsaStatus: e.flsaStatus },
      lines, missed,
      totals: {
        minutes, overtimeMinutes, scheduledMinutes: myShifts.reduce((s, x) => s + x.endMinute - x.startMinute - x.breakMinutes, 0),
        pending: lines.filter((l) => l.status === 'PENDING').length,
        late: lines.filter((l) => l.attendance === 'LATE').length,
        absent: missed.filter((m) => m.attendance === 'ABSENT').length,
      },
      overtime: overtimeMinutes > 0,
    };
  });
  return {
    weekStart: start, weekEnd: end, rows,
    summary: {
      minutes: rows.reduce((s, r) => s + r.totals.minutes, 0),
      overtimeMinutes: rows.reduce((s, r) => s + r.totals.overtimeMinutes, 0),
      pending: rows.reduce((s, r) => s + r.totals.pending, 0),
      late: rows.reduce((s, r) => s + r.totals.late, 0),
      absent: rows.reduce((s, r) => s + r.totals.absent, 0),
    },
  };
}

export interface TimeEntryInput {
  employeeId: string;
  date: string;
  clockIn: number;
  clockOut: number;
  breakMinutes?: number;
  notes?: string | null;
}

export async function createTimeEntry(ctx: AccountingContext, input: TimeEntryInput) {
  const e = await activeEmployee(ctx.companyId, input.employeeId);
  if (e.payType !== 'HOURLY') throw AppError.badRequest('Only hourly employees keep timesheets');
  validateTimes(input.clockIn, input.clockOut, input.breakMinutes ?? 0);
  if (input.date > ctx.businessDate) throw AppError.badRequest('Time cannot be recorded for a future date');
  const clash = await prisma.timeEntry.findFirst({ where: { employeeId: input.employeeId, date: dayRange(input.date, input.date), clockIn: { lt: input.clockOut }, clockOut: { gt: input.clockIn } } });
  if (clash) throw conflict('This overlaps an existing time entry');
  const shift = await prisma.shift.findFirst({ where: { employeeId: input.employeeId, date: dayRange(input.date, input.date) } });
  return prisma.timeEntry.create({
    data: { companyId: ctx.companyId, employeeId: input.employeeId, shiftId: shift?.id ?? null, date: fromIsoDay(input.date), clockIn: input.clockIn, clockOut: input.clockOut, breakMinutes: input.breakMinutes ?? 0, notes: input.notes ?? null },
  });
}

export async function updateTimeEntry(ctx: AccountingContext, id: string, input: Partial<TimeEntryInput>) {
  const t = await prisma.timeEntry.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!t) throw AppError.notFound('Time entry not found');
  if (t.payrollRunId) throw conflict('This time has been paid and is locked');
  if (t.status === 'APPROVED') throw conflict('Approved time must be reopened (rejected) before editing');
  const next = { clockIn: input.clockIn ?? t.clockIn, clockOut: input.clockOut ?? t.clockOut, breakMinutes: input.breakMinutes ?? t.breakMinutes };
  validateTimes(next.clockIn, next.clockOut, next.breakMinutes);
  return prisma.timeEntry.update({ where: { id }, data: { ...next, notes: input.notes ?? t.notes, status: 'PENDING' } });
}

/** Approve or reject one or more entries. Paid entries are locked. */
export async function decideTimeEntries(ctx: AccountingContext, ids: string[], decision: 'APPROVED' | 'REJECTED') {
  const entries = await prisma.timeEntry.findMany({ where: { id: { in: ids }, companyId: ctx.companyId } });
  if (entries.length !== ids.length) throw AppError.notFound('One or more time entries were not found');
  if (entries.some((t) => t.payrollRunId)) throw conflict('Paid time is locked');
  const r = await prisma.timeEntry.updateMany({
    where: { id: { in: ids } },
    data: { status: decision, approvedById: decision === 'APPROVED' ? ctx.userId : null, approvedAt: decision === 'APPROVED' ? new Date() : null },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'TimeEntry', entityId: ids[0]!, summary: `${decision === 'APPROVED' ? 'Approved' : 'Rejected'} ${r.count} time entr${r.count === 1 ? 'y' : 'ies'}` });
  return { updated: r.count };
}
