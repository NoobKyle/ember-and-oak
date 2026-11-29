import { z } from 'zod';
import { HR_DOCUMENT_TYPES, LEAVE_TYPES, TERMINATION_TYPES } from '../constants/statuses';
import { isoDay, positiveCents } from './finance';

const text = (max = 120) => z.string().trim().max(max).nullish();
const minuteOfDay = z.number().int().min(0).max(24 * 60);

export const employeeCreateSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  preferredName: text(60),
  email: z.string().trim().email('Enter a valid email').nullish().or(z.literal('').transform(() => null)),
  phone: text(30),
  jobTitle: z.string().trim().min(2).max(80),
  departmentId: z.string().nullish(),
  managerId: z.string().nullish(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'SEASONAL']),
  payType: z.enum(['HOURLY', 'SALARY']),
  payRateCents: positiveCents,
  flsaStatus: z.enum(['EXEMPT', 'NON_EXEMPT']),
  withholdingBps: z.number().int().min(0).max(3_700).default(300),
  hireDate: isoDay,
  addressLine1: text(),
  city: text(60),
  state: text(2),
  postalCode: text(10),
  emergencyContactName: text(80),
  emergencyContactRelation: text(40),
  emergencyContactPhone: text(30),
});
export type EmployeeCreateInput = z.infer<typeof employeeCreateSchema>;

export const employeeUpdateSchema = employeeCreateSchema
  .pick({
    firstName: true, lastName: true, preferredName: true, email: true, phone: true, addressLine1: true, city: true, state: true, postalCode: true,
    emergencyContactName: true, emergencyContactRelation: true, emergencyContactPhone: true, managerId: true, departmentId: true, withholdingBps: true,
  })
  .partial();

export const employeeListQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  status: z.enum(['ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'TERMINATED']).optional(),
  departmentId: z.string().optional(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'SEASONAL']).optional(),
});

export const promoteSchema = z.object({
  jobTitle: z.string().trim().min(2).max(80),
  payRateCents: positiveCents.nullish(),
  effectiveDate: isoDay,
  reason: text(200),
});

export const compensationSchema = z.object({
  payType: z.enum(['HOURLY', 'SALARY']),
  payRateCents: positiveCents,
  flsaStatus: z.enum(['EXEMPT', 'NON_EXEMPT']).optional(),
  effectiveDate: isoDay,
  reason: z.string().trim().min(3, 'Give a reason').max(200),
});

export const statusChangeSchema = z.object({ status: z.enum(['ACTIVE', 'ON_LEAVE']), effectiveDate: isoDay, reason: text(200) });

export const terminateSchema = z.object({
  date: isoDay,
  type: z.enum(TERMINATION_TYPES),
  reason: z.string().trim().min(3, 'Give a reason').max(300),
  rehireEligible: z.boolean(),
});

export const checklistToggleSchema = z.object({ done: z.boolean() });
export const handbookAckSchema = z.object({ date: isoDay.optional() });

// ── Payroll ─────────────────────────────────────────────────────────────

export const payrollRunCreateSchema = z
  .object({ periodStart: isoDay, periodEnd: isoDay, payDate: isoDay, employeeIds: z.array(z.string()).optional() })
  .refine((v) => v.periodEnd >= v.periodStart, { message: 'Period end must be after the start', path: ['periodEnd'] })
  .refine((v) => v.payDate >= v.periodEnd, { message: 'Pay date must be on or after the period end', path: ['payDate'] });

export const payrollItemUpdateSchema = z.object({
  regularMinutes: z.number().int().min(0).max(31 * 24 * 60),
  overtimeMinutes: z.number().int().min(0).max(31 * 24 * 60),
});

export const payrollPaySchema = z.object({ accountId: z.string().nullish() });

// ── Scheduling & time ───────────────────────────────────────────────────

export const weekQuerySchema = z.object({ week: isoDay.optional() });

export const shiftSchema = z.object({
  employeeId: z.string().min(1, 'Choose an employee'),
  date: isoDay,
  startMinute: minuteOfDay,
  endMinute: minuteOfDay,
  breakMinutes: z.number().int().min(0).max(120).default(0),
  station: text(40),
  notes: text(200),
});
export type ShiftInputBody = z.infer<typeof shiftSchema>;

export const copyWeekSchema = z.object({ fromWeek: isoDay, toWeek: isoDay });

export const timeEntrySchema = z.object({
  employeeId: z.string().min(1, 'Choose an employee'),
  date: isoDay,
  clockIn: minuteOfDay,
  clockOut: minuteOfDay,
  breakMinutes: z.number().int().min(0).max(120).default(0),
  notes: text(200),
});

export const timeDecisionSchema = z.object({ ids: z.array(z.string()).min(1), decision: z.enum(['APPROVED', 'REJECTED']) });

// ── Leave & documents ───────────────────────────────────────────────────

export const leaveCreateSchema = z
  .object({ employeeId: z.string().min(1), type: z.enum(LEAVE_TYPES), startDate: isoDay, endDate: isoDay, hours: z.number().int().positive().max(400), reason: text(200) })
  .refine((v) => v.endDate >= v.startDate, { message: 'End date must be on or after the start date', path: ['endDate'] });

export const leaveDecisionSchema = z.object({ decision: z.enum(['APPROVED', 'DENIED', 'CANCELLED']), note: text(300) });
export const leaveListQuerySchema = z.object({ status: z.enum(['PENDING', 'APPROVED', 'DENIED', 'CANCELLED']).optional(), employeeId: z.string().optional() });

export const hrDocumentQuerySchema = z.object({ employeeId: z.string().optional(), type: z.enum(HR_DOCUMENT_TYPES).optional() });
export const hrDocumentCreateSchema = z.object({
  employeeId: z.string().min(1),
  documentType: z.enum(HR_DOCUMENT_TYPES),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10, 'Write the document').max(20_000),
  issuedAt: isoDay.optional(),
  expiresAt: isoDay.nullish(),
});

/** "06:30" ↔ 390 minutes after midnight. */
export function minutesToClock(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function clockToMinutes(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h > 24 || m > 59 || (h === 24 && m > 0) ? null : h * 60 + m;
}
