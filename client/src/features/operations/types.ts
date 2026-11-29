/** API shapes for the Operations module (see server/src/services/operations). */

export interface PersonRef { id: string; name: string; jobTitle?: string; role?: string | null }

export interface OpsOverview {
  tasks: { open: number; overdue: number };
  maintenance: { outstanding: number; overdue: number; highPriority: number; byStatus: Record<string, number> };
  equipment: { readings: EquipmentReading[]; outOfRange: number };
  inspections: Array<{ id: string; title: string; status: string; dueDate: string; result: string | null; asset: string | null; completedOn: string | null; isOverdue: boolean }>;
  checklists: {
    today: Array<{ id: string; name: string; kind: string; status: RunStatus; percent: number; assignedTo: PersonRef | null; completedBy: PersonRef | null; completedAt: string | null; outOfRange: number }>;
    completedToday: number;
    week: Array<{ date: string; total: number; completed: number }>;
    weekRate: number | null;
  };
  incidents: { open: number; highOpen: number; recent: IncidentSummary[] };
  sops: { reviewsOverdue: number };
}

export interface EquipmentReading {
  asset: { id: string; assetTag: string; name: string; status: string };
  label: string;
  unit: string | null;
  min: number | null;
  max: number | null;
  value: number | null;
  date: string | null;
  at: string | null;
  outOfRange: boolean;
  exceptions7d: number;
}

// ── SOPs ──
export type SopStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'ARCHIVED';
export interface SopSummary {
  id: string;
  docNumber: string;
  title: string;
  status: SopStatus;
  department: { id: string; name: string; code: string } | null;
  owner: PersonRef | null;
  revision: number | null;
  effectiveOn: string | null;
  lastUpdated: string;
  pending: { revision: number; status: string } | null;
  nextReviewOn: string | null;
  reviewOverdue: boolean;
}
export interface SopContent {
  purpose: string;
  scope: string;
  responsibilities: Array<{ role: string; duty: string }>;
  materials: string[];
  steps: Array<{ text: string; note?: string | null }>;
}
export interface SopRevision extends SopContent {
  id: string;
  revision: number;
  status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'SUPERSEDED' | 'REJECTED';
  changeSummary: string;
  author: PersonRef | null;
  submittedOn: string | null;
  reviewedBy: PersonRef | null;
  reviewNote: string | null;
  approvedBy: PersonRef | null;
  approvedOn: string | null;
  effectiveOn: string | null;
  updatedAt: string;
  changes: string[];
}
export interface SopDetail {
  id: string;
  docNumber: string;
  title: string;
  status: SopStatus;
  department: { id: string; name: string; code: string } | null;
  owner: PersonRef | null;
  reviewIntervalMonths: number;
  nextReviewOn: string | null;
  reviewOverdue: boolean;
  archivedOn: string | null;
  current: SopRevision | null;
  pending: SopRevision | null;
  revisions: SopRevision[];
  document: { id: string; title: string } | null;
  checklists: Array<{ id: string; name: string; kind: string }>;
}

// ── Checklists ──
export type RunStatus = 'OPEN' | 'COMPLETED' | 'MISSED';
export interface Progress { total: number; done: number; required: number; doneRequired: number; percent: number; canComplete: boolean; outOfRange: number }
export interface RunSummary {
  id: string;
  date: string;
  status: RunStatus;
  template: { id: string; name: string; kind: string; frequency?: string };
  assignedTo: PersonRef | null;
  completedBy: PersonRef | null;
  completedAt: string | null;
  progress: Progress;
}
export interface RunItem {
  id: string;
  label: string;
  required: boolean;
  inputType: 'CHECK' | 'TEMPERATURE' | 'NUMBER' | 'TEXT';
  minValue: number | null;
  maxValue: number | null;
  unit: string | null;
  asset: { id: string; assetTag: string; name: string } | null;
  done: boolean;
  value: number | null;
  note: string | null;
  outOfRange: boolean;
  completedBy: PersonRef | null;
  completedAt: string | null;
  maintenanceTaskId: string | null;
}
export interface RunDetail extends RunSummary {
  editable: boolean;
  notes: string | null;
  template: { id: string; name: string; kind: string; frequency: string; sop: { id: string; docNumber: string; title: string } | null };
  items: RunItem[];
}
export interface ChecklistHistory {
  from: string;
  to: string;
  runs: RunSummary[];
  byTemplate: Array<{ id: string; name: string; kind: string; runs: number; completed: number; missed: number; outOfRange: number }>;
  daily: Array<{ date: string; runs: number; completed: number }>;
}

// ── Tasks ──
export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export interface OpsTask {
  id: string;
  number: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate: string;
  isOverdue: boolean;
  daysOverdue: number;
  assignedTo: PersonRef | null;
  createdBy: PersonRef | null;
  startedAt: string | null;
  completedBy: PersonRef | null;
  completedAt: string | null;
  completionNote: string | null;
  source: string;
  sourceId: string | null;
  createdAt: string;
  history?: Array<{ at: string; summary: string }>;
}

// ── Incidents ──
export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'ACTION_REQUIRED' | 'CLOSED';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export interface IncidentSummary {
  id: string;
  number: string;
  title: string;
  occurredAt: string;
  category: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  location: string | null;
  reportedBy: PersonRef | null;
  asset: { id: string; assetTag: string; name: string } | null;
  peopleCount: number;
  injured: boolean;
  followUpDue: string | null;
  closedOn: string | null;
}
export interface IncidentDetail {
  id: string;
  number: string;
  title: string;
  occurredAt: string;
  reportedOn: string;
  category: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  location: string | null;
  description: string;
  immediateAction: string | null;
  rootCause: string | null;
  correctiveAction: string | null;
  followUpRequired: string | null;
  followUpDue: string | null;
  followUpTask: { id: string; number: string; title: string; status: string; assignedTo: PersonRef | null; dueDate: string; isOverdue: boolean } | null;
  reportedBy: PersonRef | null;
  closedBy: PersonRef | null;
  closedOn: string | null;
  asset: { id: string; assetTag: string; name: string } | null;
  maintenance: { id: string; requestNumber: string | null; title: string; status: string } | null;
  insuranceNotified: boolean;
  closeBlocker: string | null;
  people: Array<{ id: string; role: string; injured: boolean; notes: string | null; employee: PersonRef | null; name: string | null }>;
  history: Array<{ at: string; summary: string }>;
}

// ── Daily report ──
export interface DailyReport {
  date: string;
  isToday: boolean;
  sales: {
    netCents: number; transactions: number; averageTicketCents: number; beverageCents: number; foodCents: number; retailCents: number;
    discountCents: number; cashCents: number; cardCents: number;
  } | null;
  labor: { scheduledHours: number; workedHours: number; hourlyCostCents: number; laborPercent: number | null; staff: Array<{ employee: PersonRef | null; start: number; end: number; station: string | null }> };
  checklists: Array<{ id: string; name: string; status: RunStatus; percent: number; completedBy: PersonRef | null; completedAt: string | null }>;
  temperatureExceptions: Array<{ label: string; value: number | null; unit: string | null; asset: { assetTag: string; name: string } | null; note: string | null }>;
  incidents: Array<{ id: string; number: string; title: string; severity: string; status: string }>;
  maintenanceOpened: Array<{ id: string; requestNumber: string | null; title: string; status: string; priority: string }>;
  maintenanceResolved: Array<{ id: string; requestNumber: string | null; title: string; status: string; costCents: number | null }>;
  tasksCompleted: Array<{ id: string; number: string; title: string; completedBy: PersonRef | null }>;
  tasksOutstanding: number;
  notes: { manager: PersonRef | null; notes: string | null; issues: string | null; submittedAt: string | null } | null;
  previous: string;
  next: string | null;
}

export interface EmployeeOps {
  openTasks: Array<{ id: string; number: string; title: string; dueDate: string; isOverdue: boolean }>;
  checklistsSignedOff30d: number;
  itemsCompleted30d: number;
  incidents: Array<{ id: string; number: string; title: string; status: IncidentStatus; occurredAt: string; role: string }>;
  certifications: Array<{ id: string; title: string; type: string; expiresOn: string | null; expiringSoon: boolean }>;
}
