import { z } from 'zod';
import {
  CHECKLIST_FREQUENCIES, CHECKLIST_INPUT_TYPES, INCIDENT_CATEGORIES, INCIDENT_PERSON_ROLES, INCIDENT_SEVERITIES, INCIDENT_STATUSES,
  OPS_CHECKLIST_KINDS, TASK_PRIORITIES,
} from '../constants/statuses';
import { isoDay } from './finance';

const text = (max = 120) => z.string().trim().max(max).nullish();
const id = z.string().min(1);

// ── SOPs ────────────────────────────────────────────────────────────────────

export const sopResponsibilitySchema = z.object({ role: z.string().trim().min(2).max(60), duty: z.string().trim().min(3).max(300) });
export const sopStepSchema = z.object({ text: z.string().trim().min(3).max(500), note: text(300) });

/** The content of one revision. */
export const sopContentSchema = z.object({
  purpose: z.string().trim().min(10, 'Explain why the procedure exists').max(1000),
  scope: z.string().trim().min(5).max(1000),
  responsibilities: z.array(sopResponsibilitySchema).min(1, 'Name at least one responsible role').max(20),
  materials: z.array(z.string().trim().min(2).max(120)).max(40),
  steps: z.array(sopStepSchema).min(2, 'A procedure needs at least two steps').max(60),
  changeSummary: z.string().trim().min(3, 'Summarize what changed').max(300),
});
export type SopContentInput = z.infer<typeof sopContentSchema>;

export const sopCreateSchema = sopContentSchema.extend({
  title: z.string().trim().min(3).max(120),
  departmentId: z.string().nullish(),
  ownerId: id,
  reviewIntervalMonths: z.number().int().min(1).max(36).default(12),
  authorId: id,
});
export type SopCreateInput = z.infer<typeof sopCreateSchema>;

export const sopUpdateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  departmentId: z.string().nullish(),
  ownerId: z.string().optional(),
  reviewIntervalMonths: z.number().int().min(1).max(36).optional(),
});

/** Start a new draft revision from the effective one (content optional = copy). */
export const sopReviseSchema = sopContentSchema.partial().extend({ authorId: id });
export const sopDraftUpdateSchema = sopContentSchema.partial();
export const sopSubmitSchema = z.object({ actorEmployeeId: id });
export const sopReviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REQUEST_CHANGES']),
  reviewerId: id,
  note: text(500),
  effectiveOn: isoDay.optional(),
}).refine((v) => v.decision === 'APPROVE' || (v.note && v.note.length >= 3), { message: 'Say what needs to change', path: ['note'] });
export const sopArchiveSchema = z.object({ actorEmployeeId: id, reason: text(300) });
export const sopListQuerySchema = z.object({
  status: z.string().optional(),
  departmentId: z.string().optional(),
  q: z.string().trim().max(80).optional(),
  includeArchived: z.coerce.boolean().optional(),
});

// ── Checklists ─────────────────────────────────────────────────────────────

export const checklistRunsQuerySchema = z.object({ date: isoDay.optional() });
export const checklistItemUpdateSchema = z.object({
  done: z.boolean().optional(),
  value: z.number().min(-60).max(300).nullish(),
  note: text(300),
  completedById: id,
});
export const checklistCompleteSchema = z.object({ completedById: id, notes: text(500) });
export const checklistRaiseSchema = z.object({ reportedById: id, note: text(500) });
export const checklistHistoryQuerySchema = z.object({ from: isoDay.optional(), to: isoDay.optional(), templateId: z.string().optional() });
export const checklistTemplateItemSchema = z.object({
  label: z.string().trim().min(2).max(160),
  required: z.boolean().default(true),
  inputType: z.enum(CHECKLIST_INPUT_TYPES).default('CHECK'),
  minValue: z.number().nullish(),
  maxValue: z.number().nullish(),
  unit: text(10),
  assetId: z.string().nullish(),
});
export const checklistTemplateSchema = z.object({
  name: z.string().trim().min(3).max(80),
  kind: z.enum(OPS_CHECKLIST_KINDS),
  frequency: z.enum(CHECKLIST_FREQUENCIES).default('DAILY'),
  sopId: z.string().nullish(),
  items: z.array(checklistTemplateItemSchema).min(1).max(60),
});

// ── Tasks ───────────────────────────────────────────────────────────────────

export const opsTaskCreateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: text(1000),
  assignedToId: z.string().nullish(),
  dueDate: isoDay,
  priority: z.enum(TASK_PRIORITIES).default('MEDIUM'),
});
export const opsTaskUpdateSchema = opsTaskCreateSchema.partial();
export const opsTaskActionSchema = z.object({
  action: z.enum(['start', 'complete', 'cancel', 'reopen']),
  actorEmployeeId: id,
  note: text(500),
});
export const opsTaskListQuerySchema = z.object({
  status: z.string().optional(),
  assignedToId: z.string().optional(),
  overdue: z.coerce.boolean().optional(),
});

// ── Daily report ───────────────────────────────────────────────────────────

export const dailyReportParamsSchema = z.object({ date: isoDay });
export const dailyReportNotesSchema = z.object({
  managerId: id,
  notes: text(2000),
  issues: text(2000),
  submit: z.boolean().default(false),
});

// ── Incidents ──────────────────────────────────────────────────────────────

export const incidentPersonSchema = z.object({
  employeeId: z.string().nullish(),
  name: text(80),
  role: z.enum(INCIDENT_PERSON_ROLES),
  injured: z.boolean().default(false),
  notes: text(300),
}).refine((p) => p.employeeId || (p.name && p.name.length >= 2), { message: 'Choose an employee or enter a name', path: ['name'] });

export const incidentCreateSchema = z.object({
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, 'Expected date and time'),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(INCIDENT_SEVERITIES),
  title: z.string().trim().min(3).max(120),
  location: text(80),
  description: z.string().trim().min(10, 'Describe what happened').max(2000),
  immediateAction: text(1000),
  reportedById: id,
  people: z.array(incidentPersonSchema).max(20).default([]),
  assetId: z.string().nullish(),
  insuranceNotified: z.boolean().default(false),
  /** Equipment incidents can open a maintenance request at once. */
  openMaintenance: z.boolean().default(false),
});
export type IncidentCreateInput = z.infer<typeof incidentCreateSchema>;

export const incidentUpdateSchema = z.object({
  severity: z.enum(INCIDENT_SEVERITIES).optional(),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  immediateAction: text(1000),
  rootCause: text(1000),
  correctiveAction: text(1000),
  insuranceNotified: z.boolean().optional(),
  /** Setting a follow-up creates an operational task for the assignee. */
  followUpRequired: text(500),
  followUpDue: isoDay.nullish(),
  followUpAssigneeId: z.string().nullish(),
});
export const incidentStatusSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
  actorEmployeeId: id,
  note: text(500),
});
export const incidentListQuerySchema = z.object({
  status: z.string().optional(),
  category: z.string().optional(),
  severity: z.string().optional(),
});
