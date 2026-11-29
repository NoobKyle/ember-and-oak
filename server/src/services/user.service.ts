import type { CurrentUser, NotificationList } from '@ember/shared';
import { prisma } from '../database/client';
import { AppError } from '../utils/AppError';
import { getBusinessDate } from './businessDate.service';
import { getCurrentCompanyId } from './company.service';
import { syncReminders } from './compliance/calendar';

/** Until authentication exists, the signed-in user is the company owner. */
async function currentUserRecord() {
  const companyId = await getCurrentCompanyId();
  const user = await prisma.user.findFirst({
    where: { companyId, role: 'OWNER', status: 'ACTIVE' },
    include: { employee: { select: { jobTitle: true } } },
  });
  if (!user) throw AppError.notFound('No owner user found');
  return { user, companyId };
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const { user, companyId } = await currentUserRecord();
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    jobTitle: user.employee?.jobTitle ?? null,
    businessDate: await getBusinessDate(companyId),
  };
}

export async function listNotifications(): Promise<NotificationList> {
  const { user, companyId } = await currentUserRecord();
  // Compliance reminders are generated on read so the bell always reflects today's deadlines.
  await syncReminders(prisma, companyId, await getBusinessDate(companyId));
  const rows = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 20 });
  return {
    unread: rows.filter((n) => !n.readAt).length,
    items: rows.map((n) => ({
      id: n.id, type: n.type, title: n.title, message: n.message, link: n.link,
      createdAt: n.createdAt.toISOString(), read: Boolean(n.readAt),
    })),
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  const { user } = await currentUserRecord();
  const result = await prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  if (result.count === 0) {
    const exists = await prisma.notification.count({ where: { id, userId: user.id } });
    if (!exists) throw AppError.notFound('Notification not found');
  }
}

export async function markAllNotificationsRead(): Promise<number> {
  const { user } = await currentUserRecord();
  const result = await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  return result.count;
}
