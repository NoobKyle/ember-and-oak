import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { employmentAgreement, OFFBOARDING_TEMPLATE, ONBOARDING_TEMPLATE, payDescription } from './templates';

const fullName = (e: { firstName: string; lastName: string; preferredName?: string | null }) => `${e.preferredName ?? e.firstName} ${e.lastName}`;

async function load(db: Db, companyId: string, id: string) {
  const e = await db.employee.findFirst({ where: { id, companyId }, include: { department: true, manager: true } });
  if (!e) throw AppError.notFound('Employee not found');
  return e;
}

async function event(db: Db, ctx: AccountingContext, employeeId: string, e: { type: string; date: string; summary: string; from?: unknown; to?: unknown; reason?: string | null }) {
  await db.employmentEvent.create({
    data: {
      companyId: ctx.companyId, employeeId, type: e.type, effectiveDate: fromIsoDay(e.date), summary: e.summary,
      fromValue: e.from === undefined ? null : JSON.stringify(e.from), toValue: e.to === undefined ? null : JSON.stringify(e.to),
      reason: e.reason ?? null, createdById: ctx.userId,
    },
  });
  await audit(db, ctx, { action: 'UPDATE', entityType: 'Employee', entityId: employeeId, summary: e.summary });
}

// ── Directory & profile ───────────────────────────────────────────────────

export async function listEmployees(companyId: string, filter: { q?: string; status?: string; departmentId?: string; employmentType?: string }) {
  const contains = filter.q ? { contains: filter.q } : undefined;
  const rows = await prisma.employee.findMany({
    where: {
      companyId,
      ...(filter.status && { status: filter.status }),
      ...(filter.departmentId && { departmentId: filter.departmentId }),
      ...(filter.employmentType && { employmentType: filter.employmentType }),
      ...(contains && { OR: [{ firstName: contains }, { lastName: contains }, { preferredName: contains }, { employeeNumber: contains }, { jobTitle: contains }, { email: contains }] }),
    },
    include: { department: true, manager: true },
    orderBy: [{ status: 'asc' }, { employeeNumber: 'asc' }],
  });
  return rows.map((e) => ({
    id: e.id, employeeNumber: e.employeeNumber, name: fullName(e), firstName: e.firstName, lastName: e.lastName, preferredName: e.preferredName,
    jobTitle: e.jobTitle, department: e.department ? { id: e.department.id, name: e.department.name } : null,
    status: e.status, employmentType: e.employmentType, payType: e.payType, payRateCents: e.payRateCents, flsaStatus: e.flsaStatus,
    hireDate: toIsoDay(e.hireDate), email: e.email, phone: e.phone,
    manager: e.manager ? { id: e.manager.id, name: fullName(e.manager) } : null,
  }));
}

export async function getProfile(companyId: string, id: string, today: string) {
  const e = await prisma.employee.findFirst({
    where: { id, companyId },
    include: {
      department: true, manager: true, user: { select: { id: true, email: true, status: true, role: true } },
      directReports: { select: { id: true, firstName: true, lastName: true, preferredName: true, jobTitle: true, status: true } },
      events: { orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }] },
      checklistTasks: { orderBy: [{ kind: 'asc' }, { position: 'asc' }] },
      documents: { orderBy: { issuedAt: 'desc' }, select: { id: true, title: true, category: true, documentType: true, issuedAt: true, expiresAt: true } },
      leaveRequests: { orderBy: { startDate: 'desc' }, take: 10 },
      payrollItems: { include: { run: true }, orderBy: { run: { payDate: 'desc' } }, take: 12 },
    },
  });
  if (!e) throw AppError.notFound('Employee not found');
  const year = today.slice(0, 4);
  const ytdItems = await prisma.payrollItem.findMany({
    where: { employeeId: id, run: { status: { in: ['APPROVED', 'PAID'] }, payDate: { gte: new Date(`${year}-01-01T00:00:00Z`), lte: new Date(`${year}-12-31T23:59:59Z`) } } },
  });
  const ytd = ytdItems.reduce((acc, i) => ({
    grossCents: acc.grossCents + i.grossCents,
    netCents: acc.netCents + i.netCents,
    employeeTaxesCents: acc.employeeTaxesCents + i.employeeFicaCents + i.federalWithholdingCents,
    employerTaxesCents: acc.employerTaxesCents + i.employerFicaCents + i.futaCents + i.sutaCents,
  }), { grossCents: 0, netCents: 0, employeeTaxesCents: 0, employerTaxesCents: 0 });
  const day = (d: Date | null) => (d ? toIsoDay(d) : null);

  return {
    id: e.id, employeeNumber: e.employeeNumber, firstName: e.firstName, lastName: e.lastName, preferredName: e.preferredName, name: fullName(e),
    jobTitle: e.jobTitle, status: e.status, employmentType: e.employmentType, payType: e.payType, payRateCents: e.payRateCents,
    payDescription: payDescription(e), flsaStatus: e.flsaStatus, withholdingBps: e.withholdingBps,
    department: e.department ? { id: e.department.id, name: e.department.name } : null,
    manager: e.manager ? { id: e.manager.id, name: fullName(e.manager), jobTitle: e.manager.jobTitle } : null,
    directReports: e.directReports.map((r) => ({ id: r.id, name: fullName(r), jobTitle: r.jobTitle, status: r.status })),
    contact: { email: e.email, phone: e.phone, addressLine1: e.addressLine1, city: e.city, state: e.state, postalCode: e.postalCode },
    emergencyContact: { name: e.emergencyContactName, relation: e.emergencyContactRelation, phone: e.emergencyContactPhone },
    hireDate: toIsoDay(e.hireDate), terminationDate: day(e.terminationDate), terminationReason: e.terminationReason, rehireEligible: e.rehireEligible,
    lastReviewOn: day(e.lastReviewOn), nextReviewOn: day(e.nextReviewOn),
    handbookAcknowledgedOn: day(e.handbookAcknowledgedOn), onboardingCompletedOn: day(e.onboardingCompletedOn),
    user: e.user,
    history: e.events.map((v) => ({ id: v.id, type: v.type, date: toIsoDay(v.effectiveDate), summary: v.summary, reason: v.reason, from: v.fromValue ? JSON.parse(v.fromValue) : null, to: v.toValue ? JSON.parse(v.toValue) : null })),
    checklist: e.checklistTasks.map((t) => ({ id: t.id, kind: t.kind, key: t.key, title: t.title, description: t.description, required: t.required, completedOn: day(t.completedOn) })),
    documents: e.documents.map((d) => ({ id: d.id, title: d.title, category: d.category, documentType: d.documentType, issuedAt: day(d.issuedAt), expiresAt: day(d.expiresAt) })),
    leave: e.leaveRequests.map((l) => ({ id: l.id, type: l.type, startDate: toIsoDay(l.startDate), endDate: toIsoDay(l.endDate), hours: l.hours, status: l.status })),
    payroll: e.payrollItems.map((i) => ({
      runId: i.runId, periodStart: toIsoDay(i.run.periodStart), periodEnd: toIsoDay(i.run.periodEnd), payDate: toIsoDay(i.run.payDate), status: i.run.status,
      minutes: i.regularMinutes + i.overtimeMinutes, overtimeMinutes: i.overtimeMinutes, grossCents: i.grossCents, netCents: i.netCents,
    })),
    ytd,
    onboarding: e.status === 'ONBOARDING' ? await onboardingStatus(prisma, companyId, id) : null,
  };
}

// ── Create & edit ─────────────────────────────────────────────────────────

export interface EmployeeInput {
  firstName: string;
  lastName: string;
  preferredName?: string | null;
  email?: string | null;
  phone?: string | null;
  jobTitle: string;
  departmentId?: string | null;
  managerId?: string | null;
  employmentType: string;
  payType: 'HOURLY' | 'SALARY';
  payRateCents: number;
  flsaStatus: 'EXEMPT' | 'NON_EXEMPT';
  withholdingBps?: number;
  hireDate: string;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelation?: string | null;
  emergencyContactPhone?: string | null;
}

async function nextEmployeeNumber(db: Db, companyId: string) {
  const all = await db.employee.findMany({ where: { companyId }, select: { employeeNumber: true } });
  const max = all.reduce((m, e) => Math.max(m, Number(e.employeeNumber.replace(/\D/g, '')) || 0), 1000);
  return `EO-${max + 1}`;
}

function validateCompensation(i: { payType: string; payRateCents: number; flsaStatus: string }) {
  if (!Number.isSafeInteger(i.payRateCents) || i.payRateCents <= 0) throw AppError.badRequest('Pay rate must be a positive whole number of cents');
  if (i.payType === 'HOURLY' && i.payRateCents < 7_25) throw AppError.badRequest('Hourly rate is below the $7.25 federal minimum wage');
  if (i.payType === 'HOURLY' && i.flsaStatus === 'EXEMPT') throw AppError.badRequest('Hourly employees are non-exempt in this system');
  if (i.payType === 'SALARY' && i.flsaStatus === 'EXEMPT' && i.payRateCents < 35_568_00) {
    throw AppError.badRequest('Exempt salaries must be at least $35,568/yr (federal salary threshold)');
  }
}

/** Step 1–4 of onboarding: creates the record (status ONBOARDING), assigns an ID and creates the checklist. */
export async function createEmployee(ctx: AccountingContext, input: EmployeeInput) {
  validateCompensation(input);
  return prisma.$transaction(async (tx) => {
    const employeeNumber = await nextEmployeeNumber(tx, ctx.companyId);
    const e = await tx.employee.create({
      data: { ...input, companyId: ctx.companyId, employeeNumber, hireDate: fromIsoDay(input.hireDate), status: 'ONBOARDING', withholdingBps: input.withholdingBps ?? 300 },
    });
    await tx.checklistTask.createMany({
      data: ONBOARDING_TEMPLATE.map((t, i) => ({ companyId: ctx.companyId, employeeId: e.id, kind: 'ONBOARDING', key: t.key, title: t.title, description: t.description, required: t.required, position: i })),
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'Employee', entityId: e.id, summary: `Started onboarding ${employeeNumber} ${input.firstName} ${input.lastName}` });
    return e;
  });
}

const PROFILE_FIELDS = ['firstName', 'lastName', 'preferredName', 'email', 'phone', 'addressLine1', 'city', 'state', 'postalCode',
  'emergencyContactName', 'emergencyContactRelation', 'emergencyContactPhone', 'managerId', 'departmentId', 'withholdingBps'] as const;

/** Profile edits. Title, pay and status go through their own audited actions. */
export async function updateProfile(ctx: AccountingContext, id: string, input: Partial<Record<(typeof PROFILE_FIELDS)[number], string | number | null>>) {
  const e = await load(prisma, ctx.companyId, id);
  if (input.managerId === id) throw AppError.badRequest('An employee cannot manage themselves');
  const data = Object.fromEntries(Object.entries(input).filter(([k]) => (PROFILE_FIELDS as readonly string[]).includes(k)));
  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({ where: { id }, data });
    if (input.departmentId !== undefined && input.departmentId !== e.departmentId) {
      const dept = input.departmentId ? await tx.department.findFirst({ where: { id: String(input.departmentId) } }) : null;
      await event(tx, ctx, id, { type: 'DEPARTMENT_CHANGE', date: ctx.businessDate, summary: `Moved to ${dept?.name ?? 'no department'}`, from: { department: e.department?.name ?? null }, to: { department: dept?.name ?? null } });
    } else {
      await audit(tx, ctx, { action: 'UPDATE', entityType: 'Employee', entityId: id, summary: `Updated profile for ${e.employeeNumber}`, changes: Object.keys(data) });
    }
    return updated;
  });
}

// ── Lifecycle actions ─────────────────────────────────────────────────────

function assertEmployed(e: { status: string }) {
  if (e.status === 'TERMINATED') throw conflict('This employee has been terminated');
}

export async function promote(ctx: AccountingContext, id: string, input: { jobTitle: string; payRateCents?: number | null; effectiveDate: string; reason?: string | null }) {
  const e = await load(prisma, ctx.companyId, id);
  assertEmployed(e);
  if (input.payRateCents) validateCompensation({ ...e, payRateCents: input.payRateCents });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({ where: { id }, data: { jobTitle: input.jobTitle, ...(input.payRateCents && { payRateCents: input.payRateCents }) } });
    await event(tx, ctx, id, {
      type: 'PROMOTION', date: input.effectiveDate,
      summary: `Promoted from ${e.jobTitle} to ${input.jobTitle}${input.payRateCents ? ` (${payDescription({ payType: e.payType, payRateCents: input.payRateCents })})` : ''}`,
      from: { jobTitle: e.jobTitle, payRateCents: e.payRateCents }, to: { jobTitle: input.jobTitle, payRateCents: input.payRateCents ?? e.payRateCents }, reason: input.reason,
    });
    return updated;
  });
}

export async function changeCompensation(ctx: AccountingContext, id: string, input: { payType: 'HOURLY' | 'SALARY'; payRateCents: number; flsaStatus?: 'EXEMPT' | 'NON_EXEMPT'; effectiveDate: string; reason: string }) {
  const e = await load(prisma, ctx.companyId, id);
  assertEmployed(e);
  if (e.payType === 'OWNER_DRAW') throw conflict('The owner is paid through distributions, not payroll');
  const flsaStatus = input.flsaStatus ?? (input.payType === 'HOURLY' ? 'NON_EXEMPT' : e.flsaStatus);
  validateCompensation({ ...input, flsaStatus });
  if (input.payType === e.payType && input.payRateCents === e.payRateCents) throw AppError.badRequest('Compensation is unchanged');
  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({ where: { id }, data: { payType: input.payType, payRateCents: input.payRateCents, flsaStatus } });
    const change = e.payType === input.payType && input.payRateCents > e.payRateCents ? 'raised' : 'changed';
    await event(tx, ctx, id, {
      type: 'COMPENSATION_CHANGE', date: input.effectiveDate,
      summary: `Pay ${change} from ${payDescription(e).split(',')[0]} to ${payDescription(input).split(',')[0]}`,
      from: { payType: e.payType, payRateCents: e.payRateCents }, to: { payType: input.payType, payRateCents: input.payRateCents }, reason: input.reason,
    });
    return updated;
  });
}

export async function changeStatus(ctx: AccountingContext, id: string, input: { status: 'ACTIVE' | 'ON_LEAVE'; effectiveDate: string; reason?: string | null }) {
  const e = await load(prisma, ctx.companyId, id);
  assertEmployed(e);
  if (e.status === 'ONBOARDING') throw conflict('Finish onboarding to activate this employee');
  if (e.status === input.status) throw AppError.badRequest(`Employee is already ${input.status.toLowerCase().replace('_', ' ')}`);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({ where: { id }, data: { status: input.status } });
    await event(tx, ctx, id, {
      type: 'STATUS_CHANGE', date: input.effectiveDate,
      summary: input.status === 'ON_LEAVE' ? 'Placed on leave' : 'Returned to active status',
      from: { status: e.status }, to: { status: input.status }, reason: input.reason,
    });
    return updated;
  });
}

/** Ends employment: future shifts removed, login disabled, offboarding checklist created. */
export async function terminate(ctx: AccountingContext, id: string, input: { date: string; type: 'VOLUNTARY' | 'INVOLUNTARY'; reason: string; rehireEligible: boolean }) {
  const e = await load(prisma, ctx.companyId, id);
  assertEmployed(e);
  if (e.payType === 'OWNER_DRAW') throw conflict('The owner cannot be terminated');
  return prisma.$transaction(async (tx) => {
    const removed = await tx.shift.deleteMany({ where: { employeeId: id, date: { gt: fromIsoDay(input.date) } } });
    await tx.leaveRequest.updateMany({ where: { employeeId: id, status: 'PENDING' }, data: { status: 'CANCELLED', decisionNote: 'Cancelled on termination' } });
    if (e.userId) await tx.user.update({ where: { id: e.userId }, data: { status: 'DISABLED' } });
    await tx.checklistTask.deleteMany({ where: { employeeId: id, kind: 'OFFBOARDING' } });
    await tx.checklistTask.createMany({
      data: OFFBOARDING_TEMPLATE.map((t, i) => ({
        companyId: ctx.companyId, employeeId: id, kind: 'OFFBOARDING', key: t.key, title: t.title, description: t.description, required: t.required, position: i,
        completedOn: t.key === 'schedule' ? new Date() : null, completedById: t.key === 'schedule' ? ctx.userId : null,
      })),
    });
    const updated = await tx.employee.update({
      where: { id }, data: { status: 'TERMINATED', terminationDate: fromIsoDay(input.date), terminationReason: `${input.type === 'VOLUNTARY' ? 'Resigned' : 'Dismissed'}: ${input.reason}`, rehireEligible: input.rehireEligible },
    });
    await event(tx, ctx, id, {
      type: 'TERMINATION', date: input.date,
      summary: `${input.type === 'VOLUNTARY' ? 'Resigned' : 'Employment ended'} (${removed.count} future shift${removed.count === 1 ? '' : 's'} removed)`,
      from: { status: e.status }, to: { status: 'TERMINATED' }, reason: input.reason,
    });
    return { ...updated, removedShifts: removed.count };
  });
}

export async function setChecklistTask(ctx: AccountingContext, employeeId: string, taskId: string, done: boolean) {
  const task = await prisma.checklistTask.findFirst({ where: { id: taskId, employeeId, companyId: ctx.companyId } });
  if (!task) throw AppError.notFound('Checklist task not found');
  return prisma.checklistTask.update({ where: { id: taskId }, data: { completedOn: done ? new Date() : null, completedById: done ? ctx.userId : null } });
}

// ── Onboarding workflow ───────────────────────────────────────────────────

export interface OnboardingStep {
  key: 'create' | 'id' | 'compensation' | 'department' | 'agreement' | 'checklist' | 'handbook' | 'activate';
  label: string;
  done: boolean;
  detail: string;
}

export async function onboardingStatus(db: Db, companyId: string, id: string) {
  const e = await db.employee.findFirstOrThrow({ where: { id, companyId }, include: { department: true, checklistTasks: { where: { kind: 'ONBOARDING' } } } });
  const agreement = await db.document.findFirst({ where: { employeeId: id, documentType: 'EMPLOYMENT_AGREEMENT' }, orderBy: { createdAt: 'desc' } });
  const required = e.checklistTasks.filter((t) => t.required);
  const requiredDone = required.filter((t) => t.completedOn).length;
  const steps: OnboardingStep[] = [
    { key: 'create', label: 'Create employee', done: true, detail: `${e.firstName} ${e.lastName} · starts ${toIsoDay(e.hireDate)}` },
    { key: 'id', label: 'Assign employee ID', done: Boolean(e.employeeNumber), detail: e.employeeNumber },
    { key: 'compensation', label: 'Enter compensation', done: e.payRateCents > 0, detail: payDescription(e) },
    { key: 'department', label: 'Assign department', done: Boolean(e.departmentId), detail: e.department?.name ?? 'Not assigned' },
    { key: 'agreement', label: 'Generate employment agreement', done: Boolean(agreement), detail: agreement ? `Generated ${toIsoDay(agreement.issuedAt ?? agreement.createdAt)}` : 'Not generated' },
    { key: 'checklist', label: 'Complete onboarding checklist', done: requiredDone === required.length, detail: `${requiredDone} of ${required.length} required tasks done` },
    { key: 'handbook', label: 'Record handbook acknowledgment', done: Boolean(e.handbookAcknowledgedOn), detail: e.handbookAcknowledgedOn ? `Acknowledged ${toIsoDay(e.handbookAcknowledgedOn)}` : 'Not yet acknowledged' },
    { key: 'activate', label: 'Activate employee', done: e.status !== 'ONBOARDING', detail: e.status === 'ONBOARDING' ? 'Pending' : `Activated ${e.onboardingCompletedOn ? toIsoDay(e.onboardingCompletedOn) : ''}` },
  ];
  return { steps, agreementId: agreement?.id ?? null, canActivate: steps.slice(0, 7).every((s) => s.done) };
}

/** Step 5: generates the agreement document from the template with the employee's current terms. */
export async function generateAgreement(ctx: AccountingContext, id: string) {
  const e = await load(prisma, ctx.companyId, id);
  const [company, owner] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: ctx.companyId } }),
    prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } }),
  ]);
  const body = employmentAgreement({
    company, employee: e, department: e.department?.name ?? null, manager: e.manager ? fullName(e.manager) : null,
    startDate: toIsoDay(e.hireDate), signedBy: `${owner.firstName} ${owner.lastName}, Owner`,
  });
  const title = `Employment Agreement – ${e.firstName} ${e.lastName}`;
  const doc = await prisma.document.create({
    data: {
      companyId: ctx.companyId, title, category: 'HR', documentType: 'EMPLOYMENT_AGREEMENT', employeeId: id, body,
      fileName: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`, mimeType: 'application/pdf', sizeBytes: body.length * 2,
      storageKey: `hr/agreements/${e.employeeNumber}.pdf`, issuedAt: fromIsoDay(ctx.businessDate), uploadedById: ctx.userId,
      description: `${e.jobTitle} · ${payDescription(e)}`,
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Document', entityId: doc.id, summary: `Generated employment agreement for ${e.employeeNumber}` });
  return doc;
}

/** Step 7: records that the employee read and signed the current handbook. */
export async function acknowledgeHandbook(ctx: AccountingContext, id: string, date?: string) {
  const e = await load(prisma, ctx.companyId, id);
  const updated = await prisma.employee.update({ where: { id }, data: { handbookAcknowledgedOn: fromIsoDay(date ?? ctx.businessDate) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Employee', entityId: id, summary: `Handbook acknowledged by ${e.employeeNumber}` });
  return updated;
}

/** Step 8: activation requires every earlier step; otherwise 409 lists what is missing. */
export async function activate(ctx: AccountingContext, id: string) {
  const e = await load(prisma, ctx.companyId, id);
  if (e.status !== 'ONBOARDING') throw conflict('Employee is not in onboarding');
  const status = await onboardingStatus(prisma, ctx.companyId, id);
  const missing = status.steps.slice(0, 7).filter((s) => !s.done);
  if (missing.length) throw conflict('Onboarding is not complete', missing.map((m) => ({ step: m.key, message: `${m.label}: ${m.detail}` })));
  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({ where: { id }, data: { status: 'ACTIVE', onboardingCompletedOn: new Date(), nextReviewOn: fromIsoDay(addDays(toIsoDay(e.hireDate), 90)) } });
    await event(tx, ctx, id, {
      type: 'HIRE', date: toIsoDay(e.hireDate),
      summary: `Hired as ${e.jobTitle} at ${payDescription(e).split(',')[0]}`,
      to: { jobTitle: e.jobTitle, payRateCents: e.payRateCents, employmentType: e.employmentType },
    });
    return updated;
  });
}
