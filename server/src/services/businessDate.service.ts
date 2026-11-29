import { env } from '../config/env';
import { prisma } from '../database/client';
import { toIsoDay } from '../utils/dates';

/**
 * The "today" used by business rules (overdue, due soon, current period).
 * BUSINESS_DATE overrides it; otherwise it is the last day with recorded
 * sales, so a historical dataset keeps sensible alerts whenever it is run.
 */
export async function getBusinessDate(companyId: string): Promise<string> {
  if (env.BUSINESS_DATE) return env.BUSINESS_DATE;
  const latest = await prisma.dailySales.findFirst({
    where: { companyId },
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  return toIsoDay(latest?.date ?? new Date());
}
