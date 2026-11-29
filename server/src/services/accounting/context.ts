import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { getBusinessDate } from '../businessDate.service';
import { getCurrentCompanyId } from '../company.service';

export type Db = Prisma.TransactionClient | typeof prisma;

export interface AccountingContext {
  companyId: string;
  /** Acting user. Until authentication exists this is the owner. */
  userId: string;
  businessDate: string;
}

export async function getAccountingContext(): Promise<AccountingContext> {
  const companyId = await getCurrentCompanyId();
  const [owner, businessDate] = await Promise.all([
    prisma.user.findFirst({ where: { companyId, role: 'OWNER' }, select: { id: true } }),
    getBusinessDate(companyId),
  ]);
  if (!owner) throw AppError.notFound('No owner user found');
  return { companyId, userId: owner.id, businessDate };
}

export async function audit(
  db: Db,
  ctx: AccountingContext,
  entry: { action: 'CREATE' | 'UPDATE' | 'DELETE' | 'SYSTEM'; entityType: string; entityId: string; summary: string; changes?: unknown },
) {
  await db.auditLog.create({
    data: {
      companyId: ctx.companyId,
      userId: ctx.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
      changes: entry.changes === undefined ? null : JSON.stringify(entry.changes),
    },
  });
}

/** 409 for business-rule violations (posted records, closed periods, …). */
export const conflict = (message: string, details?: unknown) => AppError.conflict(message, details);
