import type { PrismaClient } from '@prisma/client';
import {
  companySeed,
  departmentSeeds,
  documentSeeds,
  employeeSeeds,
  userSeeds,
  vendorSeeds,
  type DepartmentCode,
  type UserKey,
} from './data';

const date = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

/** Deletes all rows in dependency order. */
async function clearDatabase(prisma: PrismaClient) {
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.document.deleteMany();
  await prisma.department.updateMany({ data: { managerId: null } });
  await prisma.employee.deleteMany();
  await prisma.department.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.user.deleteMany();
  await prisma.company.deleteMany();
}

export interface SeedSummary {
  companies: number;
  users: number;
  departments: number;
  employees: number;
  vendors: number;
  documents: number;
  notifications: number;
  auditLogs: number;
}

/** Idempotent seed: wipes existing data, then inserts the baseline dataset. */
export async function runSeed(prisma: PrismaClient): Promise<SeedSummary> {
  await clearDatabase(prisma);

  return prisma.$transaction(async (tx) => {
    const company = await tx.company.create({ data: companySeed });
    const companyId = company.id;

    const users = {} as Record<UserKey, string>;
    for (const { key, ...data } of userSeeds) {
      const user = await tx.user.create({ data: { ...data, companyId } });
      users[key] = user.id;
    }

    const departments = {} as Record<DepartmentCode, string>;
    for (const dept of departmentSeeds) {
      const created = await tx.department.create({ data: { ...dept, companyId } });
      departments[dept.code] = created.id;
    }

    for (const e of employeeSeeds) {
      const employee = await tx.employee.create({
        data: {
          companyId,
          departmentId: departments[e.department],
          userId: e.userKey ? users[e.userKey] : null,
          employeeNumber: e.employeeNumber,
          firstName: e.firstName,
          lastName: e.lastName,
          preferredName: e.preferredName ?? null,
          email: `${e.firstName.toLowerCase()}.${e.lastName.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}@emberandoak.example`,
          jobTitle: e.jobTitle,
          employmentType: e.employmentType,
          payType: e.payType,
          payRateCents: e.payRateCents,
          hireDate: date(e.hireDate),
          terminationDate: e.terminationDate ? date(e.terminationDate) : null,
          status: e.status ?? 'ACTIVE',
        },
      });
      if (e.managesDepartment) {
        await tx.department.update({
          where: { id: departments[e.managesDepartment] },
          data: { managerId: employee.id },
        });
      }
    }

    const vendors: Record<string, string> = {};
    for (const v of vendorSeeds) {
      const vendor = await tx.vendor.create({ data: { ...v, companyId } });
      vendors[v.name] = vendor.id;
    }

    for (const d of documentSeeds) {
      const { vendorName, issuedAt, expiresAt, ...rest } = { vendorName: undefined, expiresAt: undefined, ...d };
      await tx.document.create({
        data: {
          ...rest,
          companyId,
          mimeType: 'application/pdf',
          sizeBytes: 180_000 + rest.fileName.length * 1_000,
          storageKey: `documents/${rest.fileName}`,
          issuedAt: date(issuedAt),
          expiresAt: expiresAt ? date(expiresAt) : null,
          vendorId: vendorName ? vendors[vendorName] : null,
          uploadedById: users.gm,
        },
      });
    }

    await tx.notification.createMany({
      data: [
        {
          companyId, userId: users.owner, type: 'WARNING',
          title: 'Supply agreement expiring',
          message: 'The Trinity River Roasters supply agreement expires on Dec 31. Review renewal terms.',
          link: '/documents',
        },
        {
          companyId, userId: users.owner, type: 'INFO',
          title: 'Welcome to Ember & Oak',
          message: 'Your management workspace is set up. Business modules will appear in the sidebar as they launch.',
        },
        {
          companyId, userId: users.gm, type: 'TASK',
          title: 'Schedule espresso machine maintenance',
          message: 'Quarterly preventive maintenance with Metroplex Espresso Service is due this month.',
          link: '/vendors',
        },
      ],
    });

    await tx.auditLog.createMany({
      data: [
        { companyId, action: 'SYSTEM', entityType: 'Company', entityId: companyId, summary: 'Database seeded with baseline data' },
        { companyId, userId: users.owner, action: 'CREATE', entityType: 'User', entityId: users.gm, summary: 'Invited general manager' },
      ],
    });

    const [usersN, deptN, empN, vendN, docN, notifN, auditN] = await Promise.all([
      tx.user.count(), tx.department.count(), tx.employee.count(), tx.vendor.count(),
      tx.document.count(), tx.notification.count(), tx.auditLog.count(),
    ]);
    return {
      companies: 1, users: usersN, departments: deptN, employees: empN,
      vendors: vendN, documents: docN, notifications: notifN, auditLogs: auditN,
    };
  });
}
