import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, monthLabel, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { accountMovements } from '../accounting/ledger';

const name = (e: { firstName: string; lastName: string; preferredName: string | null }) => `${e.preferredName ?? e.firstName} ${e.lastName}`;

// ── Leave ─────────────────────────────────────────────────────────────────

export async function listLeave(companyId: string, filter: { status?: string; employeeId?: string }) {
  const rows = await prisma.leaveRequest.findMany({
    where: { companyId, ...(filter.status && { status: filter.status }), ...(filter.employeeId && { employeeId: filter.employeeId }) },
    include: { employee: true },
    orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
  });
  const shifts = await prisma.shift.findMany({ where: { companyId, employeeId: { in: rows.map((r) => r.employeeId) } } });
  return rows.map((l) => {
    const conflicts = shifts.filter((s) => s.employeeId === l.employeeId && s.date >= l.startDate && s.date <= new Date(l.endDate.getTime() + 12 * 3_600_000)).length;
    return {
      id: l.id, employee: { id: l.employeeId, name: name(l.employee), jobTitle: l.employee.jobTitle }, type: l.type,
      startDate: toIsoDay(l.startDate), endDate: toIsoDay(l.endDate), hours: l.hours, status: l.status, reason: l.reason,
      decisionNote: l.decisionNote, decidedOn: l.decidedOn ? toIsoDay(l.decidedOn) : null, requestedOn: toIsoDay(l.createdAt),
      scheduledShifts: conflicts,
    };
  });
}

export async function createLeave(ctx: AccountingContext, input: { employeeId: string; type: string; startDate: string; endDate: string; hours: number; reason?: string | null }) {
  const e = await prisma.employee.findFirst({ where: { id: input.employeeId, companyId: ctx.companyId } });
  if (!e) throw AppError.notFound('Employee not found');
  if (e.status === 'TERMINATED') throw conflict('Employee is no longer employed');
  if (input.endDate < input.startDate) throw AppError.badRequest('End date must be on or after the start date');
  if (!Number.isInteger(input.hours) || input.hours <= 0 || input.hours > (daysBetween(input.startDate, input.endDate) + 1) * 12) throw AppError.badRequest('Hours look wrong for this date range');
  const overlap = await prisma.leaveRequest.findFirst({
    where: { employeeId: input.employeeId, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: fromIsoDay(input.endDate) }, endDate: { gte: fromIsoDay(input.startDate) } },
  });
  if (overlap) throw conflict('Overlaps an existing time-off request');
  const l = await prisma.leaveRequest.create({
    data: { companyId: ctx.companyId, employeeId: input.employeeId, type: input.type, startDate: fromIsoDay(input.startDate), endDate: fromIsoDay(input.endDate), hours: input.hours, reason: input.reason ?? null },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'LeaveRequest', entityId: l.id, summary: `${input.type.toLowerCase()} request for ${name(e)}` });
  return l;
}

export async function decideLeave(ctx: AccountingContext, id: string, decision: 'APPROVED' | 'DENIED' | 'CANCELLED', note?: string | null) {
  const l = await prisma.leaveRequest.findFirst({ where: { id, companyId: ctx.companyId }, include: { employee: true } });
  if (!l) throw AppError.notFound('Request not found');
  if (decision === 'CANCELLED' ? !['PENDING', 'APPROVED'].includes(l.status) : l.status !== 'PENDING') throw conflict(`Request is already ${l.status.toLowerCase()}`);
  if (decision === 'DENIED' && !note?.trim()) throw AppError.badRequest('Give the employee a reason when denying a request');
  const updated = await prisma.leaveRequest.update({ where: { id }, data: { status: decision, decisionNote: note ?? null, decidedById: ctx.userId, decidedOn: new Date() } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'LeaveRequest', entityId: id, summary: `${decision.toLowerCase()} ${l.type.toLowerCase()} for ${name(l.employee)}` });
  return updated;
}

// ── Documents ─────────────────────────────────────────────────────────────

export async function listHrDocuments(companyId: string, filter: { employeeId?: string; type?: string }) {
  const docs = await prisma.document.findMany({
    where: { companyId, OR: [{ category: 'HR' }, { documentType: 'HANDBOOK' }], ...(filter.employeeId && { employeeId: filter.employeeId }), ...(filter.type && { documentType: filter.type }) },
    include: { employee: true },
    orderBy: [{ issuedAt: 'desc' }],
  });
  return docs.map((d) => ({
    id: d.id, title: d.title, documentType: d.documentType, description: d.description, issuedAt: d.issuedAt ? toIsoDay(d.issuedAt) : null,
    expiresAt: d.expiresAt ? toIsoDay(d.expiresAt) : null, employee: d.employee ? { id: d.employee.id, name: name(d.employee) } : null,
  }));
}

export async function getDocument(companyId: string, id: string) {
  const d = await prisma.document.findFirst({ where: { id, companyId }, include: { employee: true, uploadedBy: true } });
  if (!d) throw AppError.notFound('Document not found');
  return {
    id: d.id, title: d.title, category: d.category, documentType: d.documentType, description: d.description, body: d.body,
    fileName: d.fileName, issuedAt: d.issuedAt ? toIsoDay(d.issuedAt) : null, expiresAt: d.expiresAt ? toIsoDay(d.expiresAt) : null,
    employee: d.employee ? { id: d.employee.id, name: name(d.employee) } : null,
    uploadedBy: d.uploadedBy ? `${d.uploadedBy.firstName} ${d.uploadedBy.lastName}` : null,
  };
}

export async function createHrDocument(ctx: AccountingContext, input: { employeeId: string; documentType: string; title: string; body: string; issuedAt?: string; expiresAt?: string | null }) {
  const e = await prisma.employee.findFirst({ where: { id: input.employeeId, companyId: ctx.companyId } });
  if (!e) throw AppError.notFound('Employee not found');
  const d = await prisma.document.create({
    data: {
      companyId: ctx.companyId, employeeId: e.id, category: 'HR', documentType: input.documentType, title: input.title, body: input.body,
      fileName: `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`, mimeType: 'text/markdown', sizeBytes: input.body.length,
      storageKey: `hr/${e.employeeNumber}/${Date.now()}.md`, issuedAt: fromIsoDay(input.issuedAt ?? ctx.businessDate),
      expiresAt: input.expiresAt ? fromIsoDay(input.expiresAt) : null, uploadedById: ctx.userId,
    },
  });
  if (input.documentType === 'PERFORMANCE_REVIEW') {
    await prisma.employee.update({ where: { id: e.id }, data: { lastReviewOn: d.issuedAt, nextReviewOn: fromIsoDay(addDays(input.issuedAt ?? ctx.businessDate, 182)) } });
    await prisma.employmentEvent.create({ data: { companyId: ctx.companyId, employeeId: e.id, type: 'REVIEW', effectiveDate: d.issuedAt!, summary: 'Performance review completed', createdById: ctx.userId } });
  }
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Document', entityId: d.id, summary: `Filed ${input.documentType.toLowerCase().replace(/_/g, ' ')} for ${e.employeeNumber}` });
  return d;
}

// ── Overview ──────────────────────────────────────────────────────────────

export async function hrOverview(ctx: AccountingContext) {
  const today = ctx.businessDate;
  const employees = await prisma.employee.findMany({ where: { companyId: ctx.companyId }, include: { documents: { where: { documentType: 'TRAINING', expiresAt: { not: null } } } } });
  const current = employees.filter((e) => e.status !== 'TERMINATED');
  const active = employees.filter((e) => e.status === 'ACTIVE');
  const [pendingLeave, pendingTime, latestClosed, runs] = await Promise.all([
    prisma.leaveRequest.count({ where: { companyId: ctx.companyId, status: 'PENDING' } }),
    prisma.timeEntry.count({ where: { companyId: ctx.companyId, status: 'PENDING' } }),
    prisma.accountingPeriod.findFirst({ where: { companyId: ctx.companyId, status: { not: 'OPEN' } }, orderBy: { month: 'desc' } }),
    prisma.payrollRun.findMany({ where: { companyId: ctx.companyId }, orderBy: { periodStart: 'desc' }, take: 6 }),
  ]);

  // Payroll expense comes from the general ledger, the same figure Finance reports.
  let monthlyPayroll = { month: '', label: '', wagesCents: 0, employerTaxesCents: 0, totalCents: 0 };
  if (latestClosed) {
    const [y, m] = latestClosed.month.split('-').map(Number) as [number, number];
    const end = toIsoDay(new Date(Date.UTC(y, m, 0, 12)));
    const moves = await accountMovements(ctx.companyId, { from: `${latestClosed.month}-01`, to: end });
    const net = (code: string) => { const mv = moves.get(code); return mv ? mv.debitCents - mv.creditCents : 0; };
    monthlyPayroll = { month: latestClosed.month, label: monthLabel(latestClosed.month), wagesCents: net('6000'), employerTaxesCents: net('6010'), totalCents: net('6000') + net('6010') };
  }

  const milestones: Array<{ employeeId: string; name: string; type: string; date: string; detail: string }> = [];
  const horizon = addDays(today, 180);
  for (const e of current) {
    const hire = toIsoDay(e.hireDate);
    if (e.status === 'ONBOARDING') milestones.push({ employeeId: e.id, name: name(e), type: 'START_DATE', date: hire, detail: `First day as ${e.jobTitle}` });
    const ninety = addDays(hire, 90);
    if (ninety >= today && ninety <= horizon) milestones.push({ employeeId: e.id, name: name(e), type: 'NINETY_DAY', date: ninety, detail: '90-day check-in' });
    for (let years = 1; years <= 40; years++) {
      const d = `${Number(hire.slice(0, 4)) + years}${hire.slice(4)}`;
      if (d > horizon) break;
      if (d >= today) milestones.push({ employeeId: e.id, name: name(e), type: 'ANNIVERSARY', date: d, detail: `${years}-year work anniversary` });
    }
    if (e.nextReviewOn && toIsoDay(e.nextReviewOn) <= horizon) milestones.push({ employeeId: e.id, name: name(e), type: 'REVIEW', date: toIsoDay(e.nextReviewOn), detail: toIsoDay(e.nextReviewOn) < today ? 'Review overdue' : 'Performance review due' });
    for (const d of e.documents) {
      const exp = toIsoDay(d.expiresAt!);
      if (exp <= horizon) milestones.push({ employeeId: e.id, name: name(e), type: 'CERTIFICATION', date: exp, detail: `${d.title.split(' – ')[0]} expires` });
    }
  }
  milestones.sort((a, b) => a.date.localeCompare(b.date));

  const reviews = current
    .filter((e) => e.nextReviewOn && toIsoDay(e.nextReviewOn) <= addDays(today, 30) && e.status !== 'ONBOARDING')
    .map((e) => ({ employeeId: e.id, name: name(e), jobTitle: e.jobTitle, dueDate: toIsoDay(e.nextReviewOn!), overdue: toIsoDay(e.nextReviewOn!) < today }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    businessDate: today,
    headcount: {
      total: current.length,
      active: active.length,
      fullTime: active.filter((e) => e.employmentType === 'FULL_TIME').length,
      partTime: active.filter((e) => e.employmentType === 'PART_TIME').length,
      seasonal: current.filter((e) => e.employmentType === 'SEASONAL').length,
      onboarding: current.filter((e) => e.status === 'ONBOARDING').length,
      onLeave: current.filter((e) => e.status === 'ON_LEAVE').length,
      terminated: employees.length - current.length,
    },
    monthlyPayroll,
    pendingLeave,
    pendingTimesheets: pendingTime,
    reviews,
    milestones: milestones.slice(0, 12),
    recentRuns: runs.map((r) => ({ id: r.id, periodStart: toIsoDay(r.periodStart), periodEnd: toIsoDay(r.periodEnd), payDate: toIsoDay(r.payDate), status: r.status, grossCents: r.grossCents, employerCostCents: r.grossCents + r.employerTaxesCents })),
  };
}
