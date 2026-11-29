import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { formatEntryNumber, postEntry } from '../accounting/posting';
import { calculatePay, hourlyGross, salaryGross, splitOvertime, workedMinutes } from './payrollCalc';

/**
 * Payroll runs: DRAFT (hours editable) → APPROVED (accrual posted to the GL,
 * timesheets locked) → PAID (net pay disbursed). Educational estimates only.
 */

const dayRange = (from: string, to: string) => ({ gte: fromIsoDay(from), lte: new Date(`${to}T23:59:59.999Z`) });
const name = (e: { firstName: string; lastName: string; preferredName: string | null }) => `${e.preferredName ?? e.firstName} ${e.lastName}`;

async function ytdWages(db: Db, employeeId: string, payDate: string, excludeRunId?: string) {
  const year = payDate.slice(0, 4);
  const agg = await db.payrollItem.aggregate({
    where: {
      employeeId,
      run: { status: { in: ['APPROVED', 'PAID'] }, payDate: { gte: new Date(`${year}-01-01T00:00:00Z`), lt: fromIsoDay(payDate) }, ...(excludeRunId && { id: { not: excludeRunId } }) },
    },
    _sum: { grossCents: true },
  });
  return agg._sum.grossCents ?? 0;
}

type EmployeeRow = Prisma.EmployeeGetPayload<object>;

/** Computes one employee's line for a period from approved time (hourly) or salary. */
async function buildItem(db: Db, e: EmployeeRow, period: { start: string; end: string; payDate: string }, minutesOverride?: { regular: number; overtime: number }) {
  let regular = 0;
  let overtime = 0;
  let gross: number;
  if (e.payType === 'SALARY') {
    const from = toIsoDay(e.hireDate) > period.start ? toIsoDay(e.hireDate) : period.start;
    const periodDays = daysBetween(period.start, period.end) + 1;
    gross = salaryGross(e.payRateCents, daysBetween(from, period.end) + 1, periodDays);
  } else {
    if (minutesOverride) {
      regular = minutesOverride.regular;
      overtime = minutesOverride.overtime;
    } else {
      const entries = await db.timeEntry.findMany({ where: { employeeId: e.id, status: 'APPROVED', payrollRunId: null, date: dayRange(period.start, period.end) } });
      const split = splitOvertime(entries.map((t) => ({ date: toIsoDay(t.date), minutes: workedMinutes(t) })), e.flsaStatus === 'EXEMPT');
      regular = split.regularMinutes;
      overtime = split.overtimeMinutes;
    }
    gross = hourlyGross(e.payRateCents, regular, overtime);
  }
  const pay = calculatePay({ grossCents: gross, withholdingBps: e.withholdingBps, ytdWagesCents: await ytdWages(db, e.id, period.payDate) });
  return {
    employeeId: e.id,
    hoursWorked: (regular + overtime) / 60,
    regularMinutes: regular,
    overtimeMinutes: overtime,
    rateCents: e.payType === 'SALARY' ? Math.floor(e.payRateCents / 26) : e.payRateCents,
    grossCents: pay.grossCents,
    employeeFicaCents: pay.employeeFicaCents,
    federalWithholdingCents: pay.federalWithholdingCents,
    netCents: pay.netCents,
    employerFicaCents: pay.employerFicaCents,
    futaCents: pay.futaCents,
    sutaCents: pay.sutaCents,
  };
}

async function refreshTotals(db: Db, runId: string) {
  const items = await db.payrollItem.findMany({ where: { runId } });
  const sum = (f: (i: (typeof items)[number]) => number) => items.reduce((s, i) => s + f(i), 0);
  return db.payrollRun.update({
    where: { id: runId },
    data: {
      grossCents: sum((i) => i.grossCents),
      employeeTaxesCents: sum((i) => i.employeeFicaCents + i.federalWithholdingCents),
      netCents: sum((i) => i.netCents),
      employerTaxesCents: sum((i) => i.employerFicaCents + i.futaCents + i.sutaCents),
    },
  });
}

export async function listRuns(companyId: string) {
  const runs = await prisma.payrollRun.findMany({ where: { companyId }, include: { _count: { select: { items: true } } }, orderBy: { periodStart: 'desc' } });
  return runs.map((r) => ({
    id: r.id, periodStart: toIsoDay(r.periodStart), periodEnd: toIsoDay(r.periodEnd), payDate: toIsoDay(r.payDate), status: r.status,
    employees: r._count.items, grossCents: r.grossCents, employeeTaxesCents: r.employeeTaxesCents, netCents: r.netCents,
    employerTaxesCents: r.employerTaxesCents, employerCostCents: r.grossCents + r.employerTaxesCents,
  }));
}

export async function getRun(companyId: string, id: string) {
  const r = await prisma.payrollRun.findFirst({
    where: { id, companyId },
    include: { items: { include: { employee: true }, orderBy: { employee: { employeeNumber: 'asc' } } }, entry: true, paymentEntry: true, _count: { select: { timeEntries: true } } },
  });
  if (!r) throw AppError.notFound('Payroll run not found');
  return {
    id: r.id, periodStart: toIsoDay(r.periodStart), periodEnd: toIsoDay(r.periodEnd), payDate: toIsoDay(r.payDate), status: r.status, notes: r.notes,
    approvedAt: r.approvedAt?.toISOString() ?? null,
    totals: {
      grossCents: r.grossCents, employeeTaxesCents: r.employeeTaxesCents, netCents: r.netCents,
      employerTaxesCents: r.employerTaxesCents, employerCostCents: r.grossCents + r.employerTaxesCents,
    },
    lockedTimeEntries: r._count.timeEntries,
    accrualEntry: r.entry ? { id: r.entry.id, number: formatEntryNumber(r.entry.entryNumber) } : null,
    paymentEntry: r.paymentEntry ? { id: r.paymentEntry.id, number: formatEntryNumber(r.paymentEntry.entryNumber) } : null,
    items: r.items.map((i) => ({
      id: i.id, employee: { id: i.employeeId, name: name(i.employee), employeeNumber: i.employee.employeeNumber, payType: i.employee.payType, flsaStatus: i.employee.flsaStatus },
      regularMinutes: i.regularMinutes, overtimeMinutes: i.overtimeMinutes, rateCents: i.rateCents, grossCents: i.grossCents,
      employeeFicaCents: i.employeeFicaCents, federalWithholdingCents: i.federalWithholdingCents,
      employeeTaxesCents: i.employeeFicaCents + i.federalWithholdingCents, netCents: i.netCents,
      employerFicaCents: i.employerFicaCents, futaCents: i.futaCents, sutaCents: i.sutaCents,
      employerTaxesCents: i.employerFicaCents + i.futaCents + i.sutaCents,
      employerCostCents: i.grossCents + i.employerFicaCents + i.futaCents + i.sutaCents,
    })),
  };
}

export async function createRun(ctx: AccountingContext, input: { periodStart: string; periodEnd: string; payDate: string; employeeIds?: string[] }) {
  const { periodStart: start, periodEnd: end, payDate } = input;
  if (end < start) throw AppError.badRequest('Period end must be after the start');
  if (daysBetween(start, end) > 30) throw AppError.badRequest('A pay period cannot exceed 31 days');
  if (payDate < end) throw AppError.badRequest('Pay date must be on or after the period end');
  const overlap = await prisma.payrollRun.findFirst({ where: { companyId: ctx.companyId, periodStart: { lte: fromIsoDay(end) }, periodEnd: { gte: fromIsoDay(start) } } });
  if (overlap) throw conflict(`Overlaps the ${toIsoDay(overlap.periodStart)} – ${toIsoDay(overlap.periodEnd)} payroll run`);

  const employees = await prisma.employee.findMany({
    where: {
      companyId: ctx.companyId, payType: { in: ['HOURLY', 'SALARY'] }, hireDate: { lte: fromIsoDay(end) },
      ...(input.employeeIds?.length && { id: { in: input.employeeIds } }),
    },
  });
  const ineligible = employees.filter((e) => e.status === 'ONBOARDING' || (e.status === 'TERMINATED' && e.terminationDate && toIsoDay(e.terminationDate) < start));
  if (input.employeeIds?.length && ineligible.length) {
    throw conflict(`Not eligible for payroll: ${ineligible.map((e) => `${name(e)} (${e.status.toLowerCase()})`).join(', ')}`);
  }
  const eligible = employees.filter((e) => !ineligible.includes(e));
  if (eligible.length === 0) throw AppError.badRequest('No eligible employees for this period');

  return prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.create({
      data: { companyId: ctx.companyId, periodStart: fromIsoDay(start), periodEnd: fromIsoDay(end), payDate: fromIsoDay(payDate), status: 'DRAFT', grossCents: 0, employeeTaxesCents: 0, netCents: 0, employerTaxesCents: 0 },
    });
    for (const e of eligible) {
      await tx.payrollItem.create({ data: { runId: run.id, ...(await buildItem(tx, e, { start, end, payDate })) } });
    }
    await refreshTotals(tx, run.id);
    await audit(tx, ctx, { action: 'CREATE', entityType: 'PayrollRun', entityId: run.id, summary: `Drafted payroll ${start} – ${end} for ${eligible.length} employees` });
    return run;
  });
}

async function draftRun(db: Db, companyId: string, id: string) {
  const r = await db.payrollRun.findFirst({ where: { id, companyId } });
  if (!r) throw AppError.notFound('Payroll run not found');
  if (r.status !== 'DRAFT') throw conflict('Only draft payroll runs can be changed');
  return r;
}

/** Owner adjusts hours on a draft line (e.g. a missed punch). Taxes are recalculated. */
export async function updateItem(ctx: AccountingContext, runId: string, itemId: string, input: { regularMinutes: number; overtimeMinutes: number }) {
  for (const v of [input.regularMinutes, input.overtimeMinutes]) if (!Number.isInteger(v) || v < 0) throw AppError.badRequest('Minutes must be whole, non-negative numbers');
  return prisma.$transaction(async (tx) => {
    const run = await draftRun(tx, ctx.companyId, runId);
    const item = await tx.payrollItem.findFirst({ where: { id: itemId, runId }, include: { employee: true } });
    if (!item) throw AppError.notFound('Payroll line not found');
    if (item.employee.payType !== 'HOURLY') throw AppError.badRequest('Salaried pay is not based on hours');
    if (item.employee.flsaStatus === 'EXEMPT' && input.overtimeMinutes > 0) throw AppError.badRequest('Exempt employees are not paid overtime');
    const next = await buildItem(tx, item.employee, { start: toIsoDay(run.periodStart), end: toIsoDay(run.periodEnd), payDate: toIsoDay(run.payDate) }, { regular: input.regularMinutes, overtime: input.overtimeMinutes });
    await tx.payrollItem.update({ where: { id: itemId }, data: next });
    await refreshTotals(tx, runId);
  });
}

export async function deleteRun(ctx: AccountingContext, id: string) {
  await draftRun(prisma, ctx.companyId, id);
  await prisma.payrollRun.delete({ where: { id } });
  await audit(prisma, ctx, { action: 'DELETE', entityType: 'PayrollRun', entityId: id, summary: 'Deleted draft payroll run' });
}

async function accounts(db: Db, companyId: string, codes: string[]) {
  const rows = await db.ledgerAccount.findMany({ where: { companyId, code: { in: codes } } });
  return new Map(rows.map((a) => [a.code, a.id]));
}

/**
 * Approval recognizes the payroll expense in the period it was earned:
 * Dr Wages (per employee) + Dr Employer payroll taxes; Cr Accrued payroll (net),
 * Cr Federal payroll taxes (both FICA halves + withholding), Cr Unemployment taxes.
 */
export async function approveRun(ctx: AccountingContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const run = await draftRun(tx, ctx.companyId, id);
    await tx.payrollItem.deleteMany({ where: { runId: id, grossCents: 0 } });
    const items = await tx.payrollItem.findMany({ where: { runId: id }, include: { employee: true } });
    if (items.length === 0) throw conflict('Nothing to pay: every line is zero');
    const a = await accounts(tx, ctx.companyId, ['6000', '6010', '2200', '2210', '2220']);
    const sum = (f: (i: (typeof items)[number]) => number) => items.reduce((s, i) => s + f(i), 0);
    const employer = sum((i) => i.employerFicaCents + i.futaCents + i.sutaCents);
    const start = toIsoDay(run.periodStart);
    const end = toIsoDay(run.periodEnd);
    const entry = await postEntry(tx, ctx, {
      date: end, source: 'PAYROLL', reference: `PR-${start}`, memo: `Payroll accrual ${start} – ${end}`,
      lines: [
        ...items.map((i) => ({ accountId: a.get('6000')!, debitCents: i.grossCents, creditCents: 0, employeeId: i.employeeId, memo: name(i.employee) })),
        { accountId: a.get('6010')!, debitCents: employer, creditCents: 0, memo: 'Employer FICA, FUTA, SUTA' },
        { accountId: a.get('2200')!, debitCents: 0, creditCents: sum((i) => i.netCents), memo: 'Net pay' },
        { accountId: a.get('2210')!, debitCents: 0, creditCents: sum((i) => i.employeeFicaCents + i.federalWithholdingCents + i.employerFicaCents), memo: 'FICA and federal withholding' },
        { accountId: a.get('2220')!, debitCents: 0, creditCents: sum((i) => i.futaCents + i.sutaCents), memo: 'FUTA and SUTA' },
      ],
    });
    const locked = await tx.timeEntry.updateMany({
      where: { companyId: ctx.companyId, employeeId: { in: items.map((i) => i.employeeId) }, status: 'APPROVED', payrollRunId: null, date: dayRange(start, end) },
      data: { payrollRunId: id },
    });
    await refreshTotals(tx, id);
    const updated = await tx.payrollRun.update({ where: { id }, data: { status: 'APPROVED', approvedAt: new Date(), entryId: entry.id } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'PayrollRun', entityId: id, summary: `Approved payroll ${start} – ${end}; posted ${formatEntryNumber(entry.entryNumber)}; locked ${locked.count} timesheet lines` });
    return updated;
  });
}

/** Disburses net pay: Dr Accrued payroll, Cr cash, dated on the pay date. */
export async function payRun(ctx: AccountingContext, id: string, input: { accountId?: string | null } = {}) {
  return prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!run) throw AppError.notFound('Payroll run not found');
    if (run.status !== 'APPROVED') throw conflict(run.status === 'DRAFT' ? 'Approve the payroll before paying it' : 'Payroll is already paid');
    const a = await accounts(tx, ctx.companyId, ['2200', '1000']);
    const cash = input.accountId ?? a.get('1000')!;
    const entry = await postEntry(tx, ctx, {
      date: toIsoDay(run.payDate), source: 'PAYROLL', reference: `PR-${toIsoDay(run.periodStart)}`,
      memo: `Payroll direct deposit – period ending ${toIsoDay(run.periodEnd)}`,
      lines: [
        { accountId: a.get('2200')!, debitCents: run.netCents, creditCents: 0 },
        { accountId: cash, debitCents: 0, creditCents: run.netCents },
      ],
    });
    const updated = await tx.payrollRun.update({ where: { id }, data: { status: 'PAID', paymentEntryId: entry.id } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'PayrollRun', entityId: id, summary: `Paid payroll ${toIsoDay(run.periodStart)}; posted ${formatEntryNumber(entry.entryNumber)}` });
    return updated;
  });
}

/** Suggested next period: the 14 days after the latest run. */
export async function nextPeriod(companyId: string) {
  const last = await prisma.payrollRun.findFirst({ where: { companyId }, orderBy: { periodEnd: 'desc' } });
  const start = last ? addDays(toIsoDay(last.periodEnd), 1) : toIsoDay(new Date());
  const end = addDays(start, 13);
  return { periodStart: start, periodEnd: end, payDate: addDays(end, 5) };
}
