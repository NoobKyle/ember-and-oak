import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { monthEnd, monthLabel, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';

/**
 * Accounting periods: OPEN → CLOSED (bookkeeper close, locks posting) →
 * REVIEWED (owner sign-off). Reopening requires a reason and is audited.
 */
export async function listPeriods(companyId: string) {
  const [periods, counts] = await Promise.all([
    prisma.accountingPeriod.findMany({ where: { companyId }, orderBy: { month: 'desc' } }),
    prisma.$queryRaw<Array<{ month: string; posted: bigint | number; drafts: bigint | number }>>`
      SELECT strftime('%Y-%m', date / 1000, 'unixepoch') AS month,
             SUM(CASE WHEN status = 'POSTED' THEN 1 ELSE 0 END) AS posted,
             SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) AS drafts
      FROM JournalEntry WHERE companyId = ${companyId} GROUP BY month`,
  ]);
  const byMonth = new Map(counts.map((c) => [c.month, { posted: Number(c.posted), drafts: Number(c.drafts) }]));
  return periods.map((p) => ({
    id: p.id,
    month: p.month,
    label: monthLabel(p.month),
    status: p.status,
    closedOn: p.closedOn ? toIsoDay(p.closedOn) : null,
    reviewedOn: p.reviewedOn ? toIsoDay(p.reviewedOn) : null,
    notes: p.notes,
    postedEntries: byMonth.get(p.month)?.posted ?? 0,
    draftEntries: byMonth.get(p.month)?.drafts ?? 0,
  }));
}

async function load(companyId: string, idOrMonth: string) {
  const p = await prisma.accountingPeriod.findFirst({ where: { companyId, OR: [{ id: idOrMonth }, { month: idOrMonth }] } });
  if (!p) throw AppError.notFound('Accounting period not found');
  return p;
}

export async function getPeriod(companyId: string, idOrMonth: string) {
  const p = await load(companyId, idOrMonth);
  return (await listPeriods(companyId)).find((x) => x.id === p.id)!;
}

export async function closePeriod(ctx: AccountingContext, idOrMonth: string) {
  const p = await load(ctx.companyId, idOrMonth);
  if (p.status !== 'OPEN') throw conflict(`${monthLabel(p.month)} is already ${p.status.toLowerCase()}`);
  if (monthEnd(p.month) > ctx.businessDate) throw conflict(`${monthLabel(p.month)} has not ended yet`);
  const drafts = await prisma.journalEntry.count({
    where: { companyId: ctx.companyId, status: 'DRAFT', date: { gte: new Date(`${p.month}-01T00:00:00Z`), lte: new Date(`${monthEnd(p.month)}T23:59:59Z`) } },
  });
  if (drafts > 0) throw conflict(`Post or delete ${drafts} draft entr${drafts === 1 ? 'y' : 'ies'} in ${monthLabel(p.month)} before closing`);
  const updated = await prisma.accountingPeriod.update({ where: { id: p.id }, data: { status: 'CLOSED', closedOn: new Date() } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'AccountingPeriod', entityId: p.id, summary: `Closed ${p.month}` });
  return updated;
}

export async function reviewPeriod(ctx: AccountingContext, idOrMonth: string, notes?: string) {
  const p = await load(ctx.companyId, idOrMonth);
  if (p.status !== 'CLOSED') throw conflict(`Only closed periods can be reviewed (${monthLabel(p.month)} is ${p.status.toLowerCase()})`);
  const updated = await prisma.accountingPeriod.update({
    where: { id: p.id },
    data: { status: 'REVIEWED', reviewedOn: new Date(), notes: notes ?? p.notes },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'AccountingPeriod', entityId: p.id, summary: `Owner reviewed ${p.month}` });
  return updated;
}

export async function reopenPeriod(ctx: AccountingContext, idOrMonth: string, reason: string) {
  const p = await load(ctx.companyId, idOrMonth);
  if (p.status === 'OPEN') throw conflict(`${monthLabel(p.month)} is already open`);
  if (!reason.trim()) throw AppError.badRequest('A reason is required to reopen a period');
  const updated = await prisma.accountingPeriod.update({
    where: { id: p.id },
    data: { status: 'OPEN', notes: `Reopened: ${reason.trim()}` },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'AccountingPeriod', entityId: p.id, summary: `Reopened ${p.month}`, changes: { reason } });
  return updated;
}
