import { z } from 'zod';
import {
  CALENDAR_SOURCES, COMPLIANCE_CATEGORIES, FILING_RULES, INSURANCE_POLICY_TYPES, LEGAL_RECORD_KINDS, LEGAL_RECORD_STATUSES,
  REG_INSPECTION_RESULTS, REG_INSPECTION_TYPES, RENEWAL_CADENCES, VENDOR_CONTRACT_TYPES,
} from '../constants/statuses';
import { isoDay, nonNegativeCents } from './finance';

const text = (max = 120) => z.string().trim().max(max).nullish();
const detail = z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().max(300) });

// ── Legal records ──────────────────────────────────────────────────────────

export const legalRecordCreateSchema = z.object({
  kind: z.enum(LEGAL_RECORD_KINDS),
  type: z.string().trim().min(2).max(40),
  title: z.string().trim().min(3).max(160),
  issuer: z.string().trim().min(2).max(120),
  referenceNumber: text(60),
  holder: text(120),
  employeeId: z.string().nullish(),
  issuedOn: isoDay.nullish(),
  effectiveOn: isoDay.nullish(),
  expiresOn: isoDay.nullish(),
  renewalCadence: z.enum(RENEWAL_CADENCES).nullish(),
  renewalLeadDays: z.number().int().min(0).max(365).default(60),
  details: z.array(detail).max(30).default([]),
  summary: text(1000),
  documentId: z.string().nullish(),
});
export const legalRecordUpdateSchema = legalRecordCreateSchema.partial().extend({ status: z.enum(LEGAL_RECORD_STATUSES).optional() });
export const legalRecordRenewSchema = z.object({
  issuedOn: isoDay,
  expiresOn: isoDay.nullish(),
  referenceNumber: text(60),
  feeNote: text(200),
});
export const legalRecordListQuerySchema = z.object({
  kind: z.string().optional(),
  type: z.string().optional(),
  status: z.string().optional(),
  employeeId: z.string().optional(),
});

// ── Inspections ────────────────────────────────────────────────────────────

export const violationSchema = z.object({
  code: z.string().trim().min(1).max(20),
  description: z.string().trim().min(3).max(300),
  severity: z.enum(['MINOR', 'MAJOR', 'CRITICAL']),
  corrected: z.boolean().default(false),
  correctedOn: isoDay.nullish(),
});
export const inspectionCreateSchema = z.object({
  date: isoDay,
  authority: z.string().trim().min(2).max(120),
  type: z.enum(REG_INSPECTION_TYPES),
  inspector: text(80),
  score: z.number().int().min(0).max(100).nullish(),
  result: z.enum(REG_INSPECTION_RESULTS),
  violations: z.array(violationSchema).max(40).default([]),
  notes: text(1000),
  followUpDue: isoDay.nullish(),
  nextExpected: isoDay.nullish(),
  legalRecordId: z.string().nullish(),
  documentId: z.string().nullish(),
}).refine((v) => v.result === 'PASS' || v.violations.length > 0, { message: 'Record the violations cited', path: ['violations'] });
export const violationCorrectSchema = z.object({ index: z.number().int().min(0), correctedOn: isoDay });

// ── Contracts ──────────────────────────────────────────────────────────────

export const contractCreateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  type: z.enum(VENDOR_CONTRACT_TYPES),
  vendorId: z.string().nullish(),
  counterparty: text(120),
  parties: text(300),
  startDate: isoDay,
  endDate: isoDay.nullish(),
  renewalDate: isoDay.nullish(),
  noticeDays: z.number().int().min(0).max(365).nullish(),
  autoRenew: z.boolean().default(false),
  annualValueCents: nonNegativeCents.nullish(),
  totalValueCents: nonNegativeCents.nullish(),
  paymentTerms: text(120),
  terms: text(2000),
  documentId: z.string().nullish(),
}).refine((v) => v.vendorId || (v.counterparty && v.counterparty.length >= 2), { message: 'Choose a vendor or name the other party', path: ['counterparty'] })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { message: 'Ends before it starts', path: ['endDate'] });
export const contractUpdateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  parties: text(300),
  endDate: isoDay.nullish(),
  renewalDate: isoDay.nullish(),
  noticeDays: z.number().int().min(0).max(365).nullish(),
  autoRenew: z.boolean().optional(),
  annualValueCents: nonNegativeCents.nullish(),
  totalValueCents: nonNegativeCents.nullish(),
  paymentTerms: text(120),
  terms: text(2000),
  notes: text(2000),
  documentId: z.string().nullish(),
});
export const contractRenewSchema = z.object({
  newEndDate: isoDay,
  annualValueCents: nonNegativeCents.nullish(),
  note: text(300),
});
export const contractListQuerySchema = z.object({ type: z.string().optional(), status: z.string().optional(), q: z.string().trim().max(80).optional() });

// ── Insurance ──────────────────────────────────────────────────────────────

export const coverageSchema = z.object({ label: z.string().trim().min(2).max(80), limitCents: nonNegativeCents, note: text(160) });
export const policyRenewSchema = z.object({
  policyNumber: z.string().trim().min(3).max(40),
  effectiveOn: isoDay,
  expiresOn: isoDay,
  premiumCents: nonNegativeCents,
  deductibleCents: nonNegativeCents.optional(),
  coverages: z.array(coverageSchema).max(20).optional(),
  notes: text(500),
}).refine((v) => v.expiresOn > v.effectiveOn, { message: 'Expiry must be after the effective date', path: ['expiresOn'] });
export const policyTypeSchema = z.enum(INSURANCE_POLICY_TYPES);

// ── Compliance calendar ────────────────────────────────────────────────────

export const calendarQuerySchema = z.object({
  from: isoDay.optional(),
  to: isoDay.optional(),
  source: z.enum(CALENDAR_SOURCES).optional(),
  includeDone: z.coerce.boolean().optional(),
});
export const complianceCreateSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.enum(COMPLIANCE_CATEGORIES),
  authority: z.string().trim().min(2).max(120),
  description: text(1000),
  dueDate: isoDay,
  recurrence: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL', 'ONE_TIME']).default('ONE_TIME'),
  rule: z.enum(FILING_RULES).nullish(),
  documentId: z.string().nullish(),
});
export const complianceCompleteSchema = z.object({
  completedOn: isoDay,
  completedById: z.string().min(1),
  confirmationRef: text(60),
  notes: text(500),
  documentId: z.string().nullish(),
});

// ── Documents ──────────────────────────────────────────────────────────────

export const documentListQuerySchema = z.object({
  category: z.string().optional(),
  q: z.string().trim().max(80).optional(),
  expiring: z.coerce.boolean().optional(),
  includeHr: z.coerce.boolean().optional(),
});
