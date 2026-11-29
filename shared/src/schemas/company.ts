import { z } from 'zod';
import { RECORD_STATUSES } from '../constants/statuses';

export const recordStatusSchema = z.enum(RECORD_STATUSES);

/** Public shape of the company profile returned by GET /api/company. */
export interface CompanyProfile {
  id: string;
  name: string;
  legalName: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  timezone: string;
  currency: string;
  status: string;
  description: string | null;
  industry: string | null;
  entityType: string;
  ownership: string;
  formationState: string | null;
  formedOn: string | null;
  einIssuedOn: string | null;
  openedOn: string | null;
  accountingMethod: string;
  fiscalYearStartMonth: number;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  counts: {
    departments: number;
    employees: number;
    vendors: number;
  };
}

/** Query string accepted by GET /api/company/departments. */
export const departmentListQuerySchema = z.object({
  status: recordStatusSchema.optional(),
});
export type DepartmentListQuery = z.infer<typeof departmentListQuerySchema>;

export interface DepartmentSummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
  employeeCount: number;
  manager: { id: string; firstName: string; lastName: string } | null;
}
