/** Response shapes for /api/hr. Money in integer cents; times in minutes after midnight. */

export interface HrOverview {
  businessDate: string;
  headcount: { total: number; active: number; fullTime: number; partTime: number; seasonal: number; onboarding: number; onLeave: number; terminated: number };
  monthlyPayroll: { month: string; label: string; wagesCents: number; employerTaxesCents: number; totalCents: number };
  pendingLeave: number;
  pendingTimesheets: number;
  reviews: Array<{ employeeId: string; name: string; jobTitle: string; dueDate: string; overdue: boolean }>;
  milestones: Array<{ employeeId: string; name: string; type: string; date: string; detail: string }>;
  recentRuns: Array<{ id: string; periodStart: string; periodEnd: string; payDate: string; status: string; grossCents: number; employerCostCents: number }>;
}

export interface EmployeeListItem {
  id: string;
  employeeNumber: string;
  name: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  jobTitle: string;
  department: { id: string; name: string } | null;
  status: string;
  employmentType: string;
  payType: string;
  payRateCents: number;
  flsaStatus: string;
  hireDate: string;
  email: string | null;
  phone: string | null;
  manager: { id: string; name: string } | null;
}

export interface OnboardingStep {
  key: string;
  label: string;
  done: boolean;
  detail: string;
}

export interface EmployeeProfile {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  name: string;
  jobTitle: string;
  status: 'ONBOARDING' | 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED';
  employmentType: string;
  payType: 'HOURLY' | 'SALARY' | 'OWNER_DRAW';
  payRateCents: number;
  payDescription: string;
  flsaStatus: 'EXEMPT' | 'NON_EXEMPT';
  withholdingBps: number;
  department: { id: string; name: string } | null;
  manager: { id: string; name: string; jobTitle: string } | null;
  directReports: Array<{ id: string; name: string; jobTitle: string; status: string }>;
  contact: { email: string | null; phone: string | null; addressLine1: string | null; city: string | null; state: string | null; postalCode: string | null };
  emergencyContact: { name: string | null; relation: string | null; phone: string | null };
  hireDate: string;
  terminationDate: string | null;
  terminationReason: string | null;
  rehireEligible: boolean | null;
  lastReviewOn: string | null;
  nextReviewOn: string | null;
  handbookAcknowledgedOn: string | null;
  onboardingCompletedOn: string | null;
  user: { id: string; email: string; status: string; role: string } | null;
  history: Array<{ id: string; type: string; date: string; summary: string; reason: string | null }>;
  checklist: Array<{ id: string; kind: 'ONBOARDING' | 'OFFBOARDING'; key: string; title: string; description: string | null; required: boolean; completedOn: string | null }>;
  documents: Array<{ id: string; title: string; category: string; documentType: string | null; issuedAt: string | null; expiresAt: string | null }>;
  leave: Array<{ id: string; type: string; startDate: string; endDate: string; hours: number; status: string }>;
  payroll: Array<{ runId: string; periodStart: string; periodEnd: string; payDate: string; status: string; minutes: number; overtimeMinutes: number; grossCents: number; netCents: number }>;
  ytd: { grossCents: number; netCents: number; employeeTaxesCents: number; employerTaxesCents: number };
  onboarding: { steps: OnboardingStep[]; agreementId: string | null; canActivate: boolean } | null;
}

export interface PayrollRunSummary {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  employees: number;
  grossCents: number;
  employeeTaxesCents: number;
  netCents: number;
  employerTaxesCents: number;
  employerCostCents: number;
}

export interface PayrollRunDetail {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  notes: string | null;
  approvedAt: string | null;
  totals: { grossCents: number; employeeTaxesCents: number; netCents: number; employerTaxesCents: number; employerCostCents: number };
  lockedTimeEntries: number;
  accrualEntry: { id: string; number: string } | null;
  paymentEntry: { id: string; number: string } | null;
  items: Array<{
    id: string;
    employee: { id: string; name: string; employeeNumber: string; payType: string; flsaStatus: string };
    regularMinutes: number; overtimeMinutes: number; rateCents: number; grossCents: number;
    employeeFicaCents: number; federalWithholdingCents: number; employeeTaxesCents: number; netCents: number;
    employerFicaCents: number; futaCents: number; sutaCents: number; employerTaxesCents: number; employerCostCents: number;
  }>;
}

export interface WeekSchedule {
  weekStart: string;
  weekEnd: string;
  days: string[];
  employees: Array<{ id: string; name: string; employeeNumber: string; jobTitle: string; department: string | null; status: string; payType: string; flsaStatus: string; scheduledMinutes: number; overtimeRisk: boolean }>;
  shifts: Array<{ id: string; employeeId: string; date: string; startMinute: number; endMinute: number; breakMinutes: number; station: string | null; notes: string | null; minutes: number }>;
  leave: Array<{ id: string; employeeId: string; type: string; startDate: string; endDate: string }>;
  totals: { byDay: number[]; minutes: number; laborCostCents: number };
}

export type Attendance = 'ON_TIME' | 'LATE' | 'LEFT_EARLY' | 'ABSENT' | 'UNSCHEDULED' | 'ON_LEAVE' | 'UPCOMING';

export interface WeekTimesheets {
  weekStart: string;
  weekEnd: string;
  rows: Array<{
    employee: { id: string; name: string; employeeNumber: string; payRateCents: number; flsaStatus: string };
    lines: Array<{ id: string; date: string; clockIn: number; clockOut: number; breakMinutes: number; minutes: number; status: 'PENDING' | 'APPROVED' | 'REJECTED'; locked: boolean; notes: string | null; attendance: Attendance; shift: { id: string; startMinute: number; endMinute: number } | null }>;
    missed: Array<{ date: string; shiftId: string; startMinute: number; endMinute: number; attendance: Attendance }>;
    totals: { minutes: number; overtimeMinutes: number; scheduledMinutes: number; pending: number; late: number; absent: number };
    overtime: boolean;
  }>;
  summary: { minutes: number; overtimeMinutes: number; pending: number; late: number; absent: number };
}

export interface LeaveRequest {
  id: string;
  employee: { id: string; name: string; jobTitle: string };
  type: string;
  startDate: string;
  endDate: string;
  hours: number;
  status: 'PENDING' | 'APPROVED' | 'DENIED' | 'CANCELLED';
  reason: string | null;
  decisionNote: string | null;
  decidedOn: string | null;
  requestedOn: string;
  scheduledShifts: number;
}

export interface HrDocumentSummary {
  id: string;
  title: string;
  documentType: string | null;
  description: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  employee: { id: string; name: string } | null;
}

export interface HrDocument extends HrDocumentSummary {
  category: string;
  body: string | null;
  fileName: string;
  uploadedBy: string | null;
}
