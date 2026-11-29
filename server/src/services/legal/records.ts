import type { inspectionCreateSchema, legalRecordCreateSchema, legalRecordListQuerySchema, legalRecordRenewSchema, legalRecordUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { parseJson } from '../operations/sops';
import { nextNumber, peopleMap, ref } from '../operations/people';

type Detail = { label: string; value: string };
export type Violation = { code: string; description: string; severity: string; corrected: boolean; correctedOn?: string | null };
const day = (d: Date | null | undefined) => (d ? toIsoDay(d) : null);

/** Effective status as of today: an active record past its expiry date reads as expired. */
export function effectiveRecordStatus(status: string, expiresOn: string | null, today: string) {
  if (status === 'ACTIVE' && expiresOn && expiresOn < today) return 'EXPIRED';
  return status;
}

type RecordRow = Awaited<ReturnType<typeof prisma.legalRecord.findFirstOrThrow>> & { document?: { id: string; title: string } | null };
function recordView(r: RecordRow, today: string, people: Awaited<ReturnType<typeof peopleMap>>) {
  const expires = day(r.expiresOn);
  const status = effectiveRecordStatus(r.status, expires, today);
  return {
    id: r.id, kind: r.kind, type: r.type, title: r.title, issuer: r.issuer, referenceNumber: r.referenceNumber, holder: r.holder,
    employee: ref(people, r.employeeId), issuedOn: day(r.issuedOn), effectiveOn: day(r.effectiveOn), expiresOn: expires,
    daysToExpiry: expires && status === 'ACTIVE' ? daysBetween(today, expires) : null,
    renewalCadence: r.renewalCadence, renewalLeadDays: r.renewalLeadDays, status,
    expiringSoon: status === 'ACTIVE' && expires !== null && daysBetween(today, expires) <= r.renewalLeadDays,
    details: parseJson<Detail[]>(r.details, []), summary: r.summary, document: r.document ?? null, renewedFromId: r.renewedFromId,
  };
}

export async function listRecords(companyId: string, today: string, filter: z.infer<typeof legalRecordListQuerySchema>) {
  const [rows, people] = await Promise.all([
    prisma.legalRecord.findMany({
      where: {
        companyId, ...(filter.kind && { kind: filter.kind }), ...(filter.type && { type: filter.type }), ...(filter.employeeId && { employeeId: filter.employeeId }),
        ...(filter.status === 'CURRENT' ? { status: { in: ['ACTIVE', 'PENDING'] } } : filter.status ? { status: filter.status } : { status: { not: 'SUPERSEDED' } }),
      },
      include: { document: { select: { id: true, title: true } } },
      orderBy: [{ kind: 'asc' }, { title: 'asc' }],
    }),
    peopleMap(prisma, companyId),
  ]);
  return rows.map((r) => recordView(r, today, people));
}

export async function getRecord(companyId: string, id: string, today: string) {
  const r = await prisma.legalRecord.findFirst({
    where: { id, companyId },
    include: { document: { select: { id: true, title: true } }, inspections: { orderBy: { date: 'desc' }, select: { id: true, number: true, date: true, type: true, result: true, score: true } } },
  });
  if (!r) throw AppError.notFound('Record not found');
  const [people, history] = await Promise.all([
    peopleMap(prisma, companyId),
    // The chain of renewals: earlier terms of the same record.
    (async () => {
      const chain: Array<{ id: string; issuedOn: string | null; expiresOn: string | null; referenceNumber: string | null; status: string }> = [];
      let prev = r.renewedFromId;
      while (prev && chain.length < 20) {
        const p = await prisma.legalRecord.findUnique({ where: { id: prev } });
        if (!p) break;
        chain.push({ id: p.id, issuedOn: day(p.issuedOn), expiresOn: day(p.expiresOn), referenceNumber: p.referenceNumber, status: p.status });
        prev = p.renewedFromId;
      }
      return chain;
    })(),
  ]);
  const renewedBy = await prisma.legalRecord.findFirst({ where: { renewedFromId: id }, select: { id: true, title: true } });
  return { ...recordView(r, today, people), inspections: r.inspections.map((i) => ({ ...i, date: toIsoDay(i.date) })), previousTerms: history, renewedBy };
}

const recordData = (input: Partial<z.infer<typeof legalRecordCreateSchema>>) => ({
  ...(input.kind && { kind: input.kind }), ...(input.type && { type: input.type }), ...(input.title && { title: input.title }), ...(input.issuer && { issuer: input.issuer }),
  ...(input.referenceNumber !== undefined && { referenceNumber: input.referenceNumber }), ...(input.holder !== undefined && { holder: input.holder }),
  ...(input.employeeId !== undefined && { employeeId: input.employeeId }),
  ...(input.issuedOn !== undefined && { issuedOn: input.issuedOn ? fromIsoDay(input.issuedOn) : null }),
  ...(input.effectiveOn !== undefined && { effectiveOn: input.effectiveOn ? fromIsoDay(input.effectiveOn) : null }),
  ...(input.expiresOn !== undefined && { expiresOn: input.expiresOn ? fromIsoDay(input.expiresOn) : null }),
  ...(input.renewalCadence !== undefined && { renewalCadence: input.renewalCadence }), ...(input.renewalLeadDays !== undefined && { renewalLeadDays: input.renewalLeadDays }),
  ...(input.details !== undefined && { details: JSON.stringify(input.details) }), ...(input.summary !== undefined && { summary: input.summary }),
  ...(input.documentId !== undefined && { documentId: input.documentId }),
});

async function checkLinks(companyId: string, input: { documentId?: string | null; employeeId?: string | null }) {
  if (input.documentId && !(await prisma.document.findFirst({ where: { id: input.documentId, companyId } }))) throw AppError.badRequest('Document not found');
  if (input.employeeId && !(await prisma.employee.findFirst({ where: { id: input.employeeId, companyId } }))) throw AppError.badRequest('Employee not found');
}

export async function createRecord(ctx: AccountingContext, input: z.infer<typeof legalRecordCreateSchema>) {
  await checkLinks(ctx.companyId, input);
  if (input.expiresOn && input.issuedOn && input.expiresOn < input.issuedOn) throw AppError.badRequest('Expires before it was issued');
  const r = await prisma.legalRecord.create({
    data: { companyId: ctx.companyId, kind: input.kind, type: input.type, title: input.title, issuer: input.issuer, status: 'ACTIVE', details: '[]', ...recordData(input) },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'LegalRecord', entityId: r.id, summary: `Added ${input.kind.toLowerCase()} record: ${input.title}` });
  return r;
}

export async function updateRecord(ctx: AccountingContext, id: string, input: z.infer<typeof legalRecordUpdateSchema>) {
  const r = await prisma.legalRecord.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!r) throw AppError.notFound('Record not found');
  if (r.status === 'SUPERSEDED') throw conflict('This term has been renewed; edit the current record instead');
  await checkLinks(ctx.companyId, input);
  const updated = await prisma.legalRecord.update({ where: { id }, data: { ...recordData(input), ...(input.status && { status: input.status }) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'LegalRecord', entityId: id, summary: `Updated ${r.title}`, changes: input });
  return updated;
}

/** Records a renewal as a new term. The old term is kept as superseded, so the history stays intact. */
export async function renewRecord(ctx: AccountingContext, id: string, input: z.infer<typeof legalRecordRenewSchema>) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.legalRecord.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!r) throw AppError.notFound('Record not found');
    if (r.status === 'SUPERSEDED') throw conflict('Already renewed');
    if (!r.expiresOn) throw conflict('This record doesn’t expire, so there is nothing to renew');
    if (input.expiresOn && input.expiresOn <= toIsoDay(r.expiresOn)) throw AppError.badRequest('The new expiry must be after the current one');
    if (input.issuedOn > ctx.businessDate) throw AppError.badRequest('Issue date can’t be in the future');
    await tx.legalRecord.update({ where: { id }, data: { status: 'SUPERSEDED' } });
    const title = r.title.replace(/(\d{4})[–-](\d{2})/, (_m, y: string) => `${Number(y) + 1}–${String(Number(y) + 2).slice(2)}`);
    const next = await tx.legalRecord.create({
      data: {
        companyId: ctx.companyId, kind: r.kind, type: r.type, title, issuer: r.issuer, referenceNumber: input.referenceNumber ?? r.referenceNumber, holder: r.holder,
        employeeId: r.employeeId, issuedOn: fromIsoDay(input.issuedOn), effectiveOn: fromIsoDay(input.issuedOn), expiresOn: input.expiresOn ? fromIsoDay(input.expiresOn) : null,
        renewalCadence: r.renewalCadence, renewalLeadDays: r.renewalLeadDays, status: 'ACTIVE', details: r.details,
        summary: input.feeNote ? `${r.summary ?? ''}\nRenewal: ${input.feeNote}`.trim() : r.summary, documentId: null, renewedFromId: r.id,
      },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'LegalRecord', entityId: next.id, summary: `Renewed ${r.title}${input.expiresOn ? ` through ${input.expiresOn}` : ''}` });
    return next;
  });
}

// ── Regulatory inspections ─────────────────────────────────────────────────

type InspectionRow = Awaited<ReturnType<typeof prisma.regulatoryInspection.findFirstOrThrow>> & {
  document?: { id: string; title: string } | null; legalRecord?: { id: string; title: string } | null;
};
function inspectionView(i: InspectionRow) {
  const violations = parseJson<Violation[]>(i.violations, []);
  return {
    id: i.id, number: i.number, date: toIsoDay(i.date), authority: i.authority, type: i.type, inspector: i.inspector, score: i.score, result: i.result,
    violations, openViolations: violations.filter((v) => !v.corrected).length, notes: i.notes,
    followUpDue: day(i.followUpDue), nextExpected: day(i.nextExpected), document: i.document ?? null, permit: i.legalRecord ?? null,
  };
}

export async function listInspections(companyId: string) {
  const rows = await prisma.regulatoryInspection.findMany({
    where: { companyId }, orderBy: { date: 'desc' },
    include: { document: { select: { id: true, title: true } }, legalRecord: { select: { id: true, title: true } } },
  });
  return rows.map(inspectionView);
}

export async function getInspection(companyId: string, id: string) {
  const i = await prisma.regulatoryInspection.findFirst({ where: { id, companyId }, include: { document: { select: { id: true, title: true } }, legalRecord: { select: { id: true, title: true } } } });
  if (!i) throw AppError.notFound('Inspection not found');
  return inspectionView(i);
}

export async function createInspection(ctx: AccountingContext, input: z.infer<typeof inspectionCreateSchema>) {
  if (input.date > ctx.businessDate) throw AppError.badRequest('Inspection date can’t be in the future');
  if (input.legalRecordId && !(await prisma.legalRecord.findFirst({ where: { id: input.legalRecordId, companyId: ctx.companyId } }))) throw AppError.badRequest('Permit not found');
  if (input.result !== 'PASS' && input.violations.some((v) => !v.corrected) && !input.followUpDue) throw AppError.badRequest('Set a follow-up date for uncorrected violations');
  const rows = await prisma.regulatoryInspection.findMany({ where: { companyId: ctx.companyId }, select: { number: true } });
  const i = await prisma.regulatoryInspection.create({
    data: {
      companyId: ctx.companyId, number: nextNumber('INS', rows.map((r) => r.number)), date: fromIsoDay(input.date), authority: input.authority, type: input.type,
      inspector: input.inspector ?? null, score: input.score ?? null, result: input.result, violations: JSON.stringify(input.violations), notes: input.notes ?? null,
      followUpDue: input.followUpDue ? fromIsoDay(input.followUpDue) : null, nextExpected: input.nextExpected ? fromIsoDay(input.nextExpected) : null,
      legalRecordId: input.legalRecordId ?? null, documentId: input.documentId ?? null,
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'RegulatoryInspection', entityId: i.id, summary: `Recorded ${input.type.toLowerCase().replace('_', ' ')} inspection: ${input.result.toLowerCase().replaceAll('_', ' ')}${input.score != null ? ` (${input.score})` : ''}` });
  return i;
}

/** Marks a cited violation corrected; when all are corrected the follow-up drops off the calendar. */
export async function correctViolation(ctx: AccountingContext, id: string, index: number, correctedOn: string) {
  const i = await prisma.regulatoryInspection.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!i) throw AppError.notFound('Inspection not found');
  const violations = parseJson<Violation[]>(i.violations, []);
  const v = violations[index];
  if (!v) throw AppError.badRequest('Violation not found');
  if (v.corrected) throw conflict('Already marked corrected');
  if (correctedOn > ctx.businessDate || correctedOn < toIsoDay(i.date)) throw AppError.badRequest('Correction date must be between the inspection and today');
  violations[index] = { ...v, corrected: true, correctedOn };
  const allDone = violations.every((x) => x.corrected);
  await prisma.regulatoryInspection.update({ where: { id }, data: { violations: JSON.stringify(violations), ...(allDone && { followUpDue: null }) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'RegulatoryInspection', entityId: id, summary: `Violation ${v.code} corrected on ${correctedOn}` });
  return { id };
}
