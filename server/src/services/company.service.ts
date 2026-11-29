import type { CompanyProfile, DepartmentListQuery, DepartmentSummary } from '@ember/shared';
import { prisma } from '../database/client';
import { AppError } from '../utils/AppError';

/**
 * The platform serves a single cafe, so the "current" company is the first
 * active one. When authentication arrives this will come from the session.
 */
export async function getCurrentCompanyId(): Promise<string> {
  const company = await prisma.company.findFirst({
    where: { status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!company) throw AppError.notFound('No active company found. Run `npm run db:seed`.');
  return company.id;
}

export async function getCompanyProfile(): Promise<CompanyProfile> {
  const id = await getCurrentCompanyId();
  const company = await prisma.company.findUniqueOrThrow({
    where: { id },
    include: {
      _count: {
        select: {
          departments: { where: { status: 'ACTIVE' } },
          employees: { where: { status: 'ACTIVE' } },
          vendors: { where: { status: 'ACTIVE' } },
        },
      },
    },
  });

  const { _count, ein: _ein, country: _country, ...rest } = company;
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  return {
    ...rest,
    formedOn: day(company.formedOn),
    einIssuedOn: day(company.einIssuedOn),
    openedOn: day(company.openedOn),
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
    counts: { departments: _count.departments, employees: _count.employees, vendors: _count.vendors },
  };
}

export async function listDepartments(query: DepartmentListQuery): Promise<DepartmentSummary[]> {
  const companyId = await getCurrentCompanyId();
  const departments = await prisma.department.findMany({
    where: { companyId, ...(query.status && { status: query.status }) },
    orderBy: { name: 'asc' },
    include: {
      manager: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { employees: { where: { status: 'ACTIVE' } } } },
    },
  });

  return departments.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description,
    status: d.status,
    employeeCount: d._count.employees,
    manager: d.manager,
  }));
}
