import type { sopCreateSchema, sopDraftUpdateSchema, sopListQuerySchema, sopReviewSchema, sopReviseSchema, sopUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { nextByRecurrence } from '../compliance/schedule';
import { nextNumber, peopleMap, ref, requireActiveEmployee, requireApprover, type PeopleMap } from './people';
import { sopRevisionMove, sopStatusFor } from './workflow';

type Responsibility = { role: string; duty: string };
type Step = { text: string; note?: string | null };
const PENDING = ['DRAFT', 'IN_REVIEW', 'REJECTED'];

export const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};

const addMonths = (day: string, months: number) => {
  let d = day;
  for (let i = 0; i < Math.floor(months / 12); i++) d = nextByRecurrence('ANNUAL', d)!;
  for (let i = 0; i < months % 12; i++) d = nextByRecurrence('MONTHLY', d)!;
  return d;
};

type RevisionRow = Awaited<ReturnType<typeof prisma.sopRevision.findFirstOrThrow>>;

function content(r: RevisionRow) {
  return {
    purpose: r.purpose, scope: r.scope,
    responsibilities: parseJson<Responsibility[]>(r.responsibilities, []),
    materials: parseJson<string[]>(r.materials, []),
    steps: parseJson<Step[]>(r.steps, []),
  };
}

/** What changed between two revisions, in plain words. */
export function diffRevisions(prev: ReturnType<typeof content> | null, next: ReturnType<typeof content>): string[] {
  if (!prev) return ['First issue'];
  const out: string[] = [];
  if (prev.purpose !== next.purpose) out.push('Purpose reworded');
  if (prev.scope !== next.scope) out.push('Scope changed');
  const diffList = (label: string, a: string[], b: string[]) => {
    const added = b.filter((x) => !a.includes(x)).length;
    const removed = a.filter((x) => !b.includes(x)).length;
    if (added || removed) out.push(`${label}: ${[added && `${added} added`, removed && `${removed} removed`].filter(Boolean).join(', ')}`);
    else if (a.join('\n') !== b.join('\n')) out.push(`${label}: reordered`);
  };
  diffList('Steps', prev.steps.map((s) => s.text), next.steps.map((s) => s.text));
  diffList('Materials', prev.materials, next.materials);
  diffList('Responsibilities', prev.responsibilities.map((r) => `${r.role}: ${r.duty}`), next.responsibilities.map((r) => `${r.role}: ${r.duty}`));
  return out.length ? out : ['No content changes'];
}

function revisionView(r: RevisionRow, people: PeopleMap, prev: RevisionRow | null) {
  const c = content(r);
  return {
    id: r.id, revision: r.revision, status: r.status, ...c, changeSummary: r.changeSummary,
    author: ref(people, r.authorId), submittedOn: r.submittedOn ? toIsoDay(r.submittedOn) : null,
    reviewedBy: ref(people, r.reviewedById), reviewNote: r.reviewNote,
    approvedBy: ref(people, r.approvedById), approvedOn: r.approvedOn ? toIsoDay(r.approvedOn) : null,
    effectiveOn: r.effectiveOn ? toIsoDay(r.effectiveOn) : null, updatedAt: r.updatedAt.toISOString(),
    changes: diffRevisions(prev ? content(prev) : null, c),
  };
}

export async function listSops(companyId: string, today: string, filter: z.infer<typeof sopListQuerySchema>) {
  const [rows, people, departments] = await Promise.all([
    prisma.sop.findMany({
      where: {
        companyId,
        ...(filter.status ? { status: filter.status } : filter.includeArchived ? {} : { status: { not: 'ARCHIVED' } }),
        ...(filter.departmentId && { departmentId: filter.departmentId }),
        ...(filter.q && { OR: [{ title: { contains: filter.q } }, { docNumber: { contains: filter.q } }] }),
      },
      include: { revisions: { orderBy: { revision: 'desc' } } },
      orderBy: { docNumber: 'asc' },
    }),
    peopleMap(prisma, companyId),
    prisma.department.findMany({ where: { companyId } }),
  ]);
  const dept = new Map(departments.map((d) => [d.id, { id: d.id, name: d.name, code: d.code }]));
  return rows.map((s) => {
    const current = s.revisions.find((r) => r.id === s.currentRevisionId) ?? null;
    const pending = s.revisions.find((r) => PENDING.includes(r.status)) ?? null;
    const next = s.nextReviewOn ? toIsoDay(s.nextReviewOn) : null;
    return {
      id: s.id, docNumber: s.docNumber, title: s.title, status: s.status, department: s.departmentId ? dept.get(s.departmentId) ?? null : null,
      owner: ref(people, s.ownerId), revision: current?.revision ?? null, effectiveOn: current?.effectiveOn ? toIsoDay(current.effectiveOn) : null,
      lastUpdated: toIsoDay(s.revisions[0]?.updatedAt ?? s.updatedAt),
      pending: pending ? { revision: pending.revision, status: pending.status } : null,
      nextReviewOn: next, reviewOverdue: s.status === 'APPROVED' && next !== null && next < today,
    };
  });
}

export async function getSop(companyId: string, id: string, today: string) {
  const s = await prisma.sop.findFirst({
    where: { id, companyId },
    include: { revisions: { orderBy: { revision: 'asc' } }, document: { select: { id: true, title: true } }, templates: { select: { id: true, name: true, kind: true } } },
  });
  if (!s) throw AppError.notFound('SOP not found');
  const [people, department] = await Promise.all([
    peopleMap(prisma, companyId),
    s.departmentId ? prisma.department.findUnique({ where: { id: s.departmentId } }) : null,
  ]);
  const revisions = s.revisions.map((r, i) => revisionView(r, people, i > 0 ? s.revisions[i - 1]! : null));
  const current = revisions.find((r) => r.id === s.currentRevisionId) ?? null;
  const pending = revisions.find((r) => PENDING.includes(r.status)) ?? null;
  const next = s.nextReviewOn ? toIsoDay(s.nextReviewOn) : null;
  return {
    id: s.id, docNumber: s.docNumber, title: s.title, status: s.status,
    department: department ? { id: department.id, name: department.name, code: department.code } : null,
    owner: ref(people, s.ownerId), reviewIntervalMonths: s.reviewIntervalMonths, nextReviewOn: next,
    reviewOverdue: s.status === 'APPROVED' && next !== null && next < today, archivedOn: s.archivedOn ? toIsoDay(s.archivedOn) : null,
    current, pending, revisions: [...revisions].reverse(), document: s.document, checklists: s.templates,
  };
}

async function docNumberFor(db: Db, companyId: string, departmentId: string | null | undefined) {
  const dept = departmentId ? await db.department.findFirst({ where: { id: departmentId, companyId } }) : null;
  if (departmentId && !dept) throw AppError.badRequest('Department not found');
  const prefix = `SOP-${dept?.code ?? 'GEN'}`;
  const rows = await db.sop.findMany({ where: { companyId, docNumber: { startsWith: prefix } }, select: { docNumber: true } });
  return nextNumber(prefix, rows.map((r) => r.docNumber), 1, 3);
}

const revisionData = (input: Partial<z.infer<typeof sopDraftUpdateSchema>>) => ({
  ...(input.purpose !== undefined && { purpose: input.purpose }),
  ...(input.scope !== undefined && { scope: input.scope }),
  ...(input.responsibilities !== undefined && { responsibilities: JSON.stringify(input.responsibilities) }),
  ...(input.materials !== undefined && { materials: JSON.stringify(input.materials) }),
  ...(input.steps !== undefined && { steps: JSON.stringify(input.steps.map((s) => ({ text: s.text, ...(s.note && { note: s.note }) }))) }),
  ...(input.changeSummary !== undefined && { changeSummary: input.changeSummary }),
});

export async function createSop(ctx: AccountingContext, input: z.infer<typeof sopCreateSchema>) {
  return prisma.$transaction(async (tx) => {
    await requireActiveEmployee(tx, ctx.companyId, input.ownerId, 'Document owner');
    await requireActiveEmployee(tx, ctx.companyId, input.authorId, 'Author');
    const docNumber = await docNumberFor(tx, ctx.companyId, input.departmentId);
    const sop = await tx.sop.create({
      data: { companyId: ctx.companyId, docNumber, title: input.title, departmentId: input.departmentId ?? null, ownerId: input.ownerId, status: 'DRAFT', reviewIntervalMonths: input.reviewIntervalMonths },
    });
    await tx.sopRevision.create({
      data: {
        sopId: sop.id, revision: 1, status: 'DRAFT', authorId: input.authorId,
        purpose: input.purpose, scope: input.scope, responsibilities: '[]', materials: '[]', steps: '[]', changeSummary: input.changeSummary,
        ...revisionData(input),
      },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'Sop', entityId: sop.id, summary: `Drafted ${docNumber} ${input.title}` });
    return sop;
  });
}

async function loadSop(db: Db, companyId: string, id: string) {
  const s = await db.sop.findFirst({ where: { id, companyId }, include: { revisions: { orderBy: { revision: 'desc' } } } });
  if (!s) throw AppError.notFound('SOP not found');
  return s;
}

export async function updateSop(ctx: AccountingContext, id: string, input: z.infer<typeof sopUpdateSchema>) {
  const s = await loadSop(prisma, ctx.companyId, id);
  if (s.status === 'ARCHIVED') throw conflict('Restore the SOP before editing it');
  if (input.ownerId) await requireActiveEmployee(prisma, ctx.companyId, input.ownerId, 'Document owner');
  const updated = await prisma.sop.update({
    where: { id },
    data: {
      ...(input.title && { title: input.title }), ...(input.ownerId && { ownerId: input.ownerId }),
      ...(input.departmentId !== undefined && { departmentId: input.departmentId }),
      ...(input.reviewIntervalMonths && { reviewIntervalMonths: input.reviewIntervalMonths }),
    },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `Updated ${s.docNumber} details`, changes: input });
  return updated;
}

/** Starts revision n+1 from the effective one. The effective revision stays in force until n+1 is approved. */
export async function reviseSop(ctx: AccountingContext, id: string, input: z.infer<typeof sopReviseSchema>) {
  return prisma.$transaction(async (tx) => {
    const s = await loadSop(tx, ctx.companyId, id);
    if (s.status === 'ARCHIVED') throw conflict('Restore the SOP before revising it');
    const pending = s.revisions.find((r) => PENDING.includes(r.status));
    if (pending) throw conflict(`Revision ${pending.revision} is already ${pending.status === 'IN_REVIEW' ? 'in review' : 'in draft'}; finish it first`);
    await requireActiveEmployee(tx, ctx.companyId, input.authorId, 'Author');
    const base = s.revisions.find((r) => r.id === s.currentRevisionId) ?? s.revisions[0]!;
    const n = s.revisions[0]!.revision + 1;
    const rev = await tx.sopRevision.create({
      data: {
        sopId: id, revision: n, status: 'DRAFT', authorId: input.authorId,
        purpose: base.purpose, scope: base.scope, responsibilities: base.responsibilities, materials: base.materials, steps: base.steps,
        changeSummary: `Revision ${n} draft`, ...revisionData(input),
      },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'Sop', entityId: id, summary: `Started revision ${n} of ${s.docNumber}` });
    return rev;
  });
}

export async function updateDraft(ctx: AccountingContext, id: string, input: z.infer<typeof sopDraftUpdateSchema>) {
  const s = await loadSop(prisma, ctx.companyId, id);
  const draft = s.revisions.find((r) => PENDING.includes(r.status));
  if (!draft || !sopRevisionMove(draft.status, 'edit')) {
    throw conflict(draft?.status === 'IN_REVIEW' ? 'This revision is in review; request changes before editing' : 'There is no draft to edit. Start a new revision.');
  }
  await prisma.sopRevision.update({ where: { id: draft.id }, data: { ...revisionData(input), status: 'DRAFT' } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `Edited draft revision ${draft.revision} of ${s.docNumber}` });
  return { id };
}

export async function submitSop(ctx: AccountingContext, id: string, actorEmployeeId: string) {
  return prisma.$transaction(async (tx) => {
    const s = await loadSop(tx, ctx.companyId, id);
    const actor = await requireActiveEmployee(tx, ctx.companyId, actorEmployeeId);
    const draft = s.revisions.find((r) => PENDING.includes(r.status));
    if (!draft || !sopRevisionMove(draft.status, 'submit')) throw conflict(draft ? 'Already in review' : 'Nothing to submit');
    const steps = parseJson<Step[]>(draft.steps, []);
    if (steps.length < 2) throw conflict('Add at least two steps before submitting');
    await tx.sopRevision.update({ where: { id: draft.id }, data: { status: 'IN_REVIEW', submittedOn: fromIsoDay(ctx.businessDate), reviewNote: null } });
    if (s.status !== 'ARCHIVED') await tx.sop.update({ where: { id }, data: { status: sopStatusFor(Boolean(s.currentRevisionId), 'IN_REVIEW', false) } });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `${actor.firstName} submitted revision ${draft.revision} of ${s.docNumber} for review` });
    return { id };
  });
}

/**
 * Approve or send back the revision in review. Approval needs a manager or the owner who is not
 * the author; the approved revision becomes effective and the previous one is superseded.
 */
export async function reviewSop(ctx: AccountingContext, id: string, input: z.infer<typeof sopReviewSchema>) {
  return prisma.$transaction(async (tx) => {
    const s = await loadSop(tx, ctx.companyId, id);
    const rev = s.revisions.find((r) => r.status === 'IN_REVIEW');
    if (!rev) throw conflict('No revision is waiting for review');
    const reviewer = await requireApprover(tx, ctx.companyId, input.reviewerId, 'approve SOPs');
    if (input.decision === 'APPROVE' && reviewer.id === rev.authorId) throw conflict('The author can’t approve their own revision; ask another manager');
    if (input.decision === 'REQUEST_CHANGES') {
      await tx.sopRevision.update({ where: { id: rev.id }, data: { status: 'REJECTED', reviewedById: reviewer.id, reviewNote: input.note ?? null } });
      await tx.sop.update({ where: { id }, data: { status: sopStatusFor(Boolean(s.currentRevisionId), 'REJECTED', s.status === 'ARCHIVED') } });
      await audit(tx, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `Changes requested on revision ${rev.revision} of ${s.docNumber}: ${input.note}` });
      return { id };
    }
    const effective = input.effectiveOn ?? ctx.businessDate;
    if (s.currentRevisionId) await tx.sopRevision.update({ where: { id: s.currentRevisionId }, data: { status: 'SUPERSEDED' } });
    await tx.sopRevision.update({
      where: { id: rev.id },
      data: { status: 'APPROVED', reviewedById: reviewer.id, reviewNote: input.note ?? null, approvedById: reviewer.id, approvedOn: fromIsoDay(ctx.businessDate), effectiveOn: fromIsoDay(effective) },
    });
    await tx.sop.update({
      where: { id },
      data: { status: 'APPROVED', currentRevisionId: rev.id, nextReviewOn: fromIsoDay(addMonths(effective, s.reviewIntervalMonths)), archivedOn: null },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `${reviewer.firstName} approved revision ${rev.revision} of ${s.docNumber}, effective ${effective}` });
    return { id };
  });
}

/** Periodic review with no changes needed: pushes the next review date out one interval. */
export async function confirmSopReview(ctx: AccountingContext, id: string, actorEmployeeId: string) {
  const s = await loadSop(prisma, ctx.companyId, id);
  if (s.status !== 'APPROVED') throw conflict('Only an approved SOP can be confirmed as reviewed');
  const reviewer = await requireApprover(prisma, ctx.companyId, actorEmployeeId, 'sign off SOP reviews');
  const next = addMonths(ctx.businessDate, s.reviewIntervalMonths);
  await prisma.sop.update({ where: { id }, data: { nextReviewOn: fromIsoDay(next) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `${reviewer.firstName} reviewed ${s.docNumber} with no changes; next review ${next}` });
  return { id };
}

export async function archiveSop(ctx: AccountingContext, id: string, actorEmployeeId: string, reason?: string | null) {
  const s = await loadSop(prisma, ctx.companyId, id);
  if (s.status === 'ARCHIVED') throw conflict('Already archived');
  const actor = await requireApprover(prisma, ctx.companyId, actorEmployeeId, 'archive SOPs');
  await prisma.sop.update({ where: { id }, data: { status: 'ARCHIVED', archivedOn: fromIsoDay(ctx.businessDate) } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `${actor.firstName} archived ${s.docNumber}${reason ? `: ${reason}` : ''}` });
  return { id };
}

export async function restoreSop(ctx: AccountingContext, id: string, actorEmployeeId: string) {
  const s = await loadSop(prisma, ctx.companyId, id);
  if (s.status !== 'ARCHIVED') throw conflict('This SOP is not archived');
  const actor = await requireApprover(prisma, ctx.companyId, actorEmployeeId, 'restore SOPs');
  const pending = s.revisions.find((r) => PENDING.includes(r.status));
  await prisma.sop.update({ where: { id }, data: { status: sopStatusFor(Boolean(s.currentRevisionId), pending?.status ?? null, false), archivedOn: null } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Sop', entityId: id, summary: `${actor.firstName} restored ${s.docNumber}` });
  return { id };
}
