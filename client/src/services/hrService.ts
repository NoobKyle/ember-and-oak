import type { EmployeeCreateInput } from '@ember/shared';
import type {
  EmployeeListItem,
  EmployeeProfile,
  HrDocument,
  HrDocumentSummary,
  HrOverview,
  LeaveRequest,
  PayrollRunDetail,
  PayrollRunSummary,
  WeekSchedule,
  WeekTimesheets,
} from '@/features/hr/types';
import { apiClient } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;
const base = '/hr';
const e = (id: string) => `${base}/employees/${id}`;

export const hrService = {
  overview: () => apiClient.get<HrOverview>(`${base}/overview`),

  employees: (query: Query = {}) => apiClient.get<EmployeeListItem[]>(`${base}/employees`, { query }),
  employee: (id: string) => apiClient.get<EmployeeProfile>(e(id)),
  createEmployee: (input: EmployeeCreateInput) => apiClient.post<EmployeeProfile>(`${base}/employees`, input),
  updateEmployee: (id: string, input: Record<string, unknown>) => apiClient.patch<EmployeeProfile>(e(id), input),
  promote: (id: string, input: { jobTitle: string; payRateCents?: number | null; effectiveDate: string; reason?: string }) => apiClient.post<EmployeeProfile>(`${e(id)}/promote`, input),
  compensation: (id: string, input: { payType: 'HOURLY' | 'SALARY'; payRateCents: number; effectiveDate: string; reason: string }) => apiClient.post<EmployeeProfile>(`${e(id)}/compensation`, input),
  status: (id: string, input: { status: 'ACTIVE' | 'ON_LEAVE'; effectiveDate: string; reason?: string }) => apiClient.post<EmployeeProfile>(`${e(id)}/status`, input),
  terminate: (id: string, input: { date: string; type: 'VOLUNTARY' | 'INVOLUNTARY'; reason: string; rehireEligible: boolean }) => apiClient.post<EmployeeProfile>(`${e(id)}/terminate`, input),
  toggleTask: (id: string, taskId: string, done: boolean) => apiClient.post<EmployeeProfile>(`${e(id)}/checklist/${taskId}`, { done }),
  generateAgreement: (id: string) => apiClient.post<EmployeeProfile>(`${e(id)}/onboarding/agreement`),
  acknowledgeHandbook: (id: string) => apiClient.post<EmployeeProfile>(`${e(id)}/onboarding/handbook`, {}),
  activate: (id: string) => apiClient.post<EmployeeProfile>(`${e(id)}/onboarding/activate`),

  payrollRuns: () => apiClient.get<{ runs: PayrollRunSummary[]; next: { periodStart: string; periodEnd: string; payDate: string } }>(`${base}/payroll-runs`),
  payrollRun: (id: string) => apiClient.get<PayrollRunDetail>(`${base}/payroll-runs/${id}`),
  createRun: (input: { periodStart: string; periodEnd: string; payDate: string; employeeIds?: string[] }) => apiClient.post<PayrollRunDetail>(`${base}/payroll-runs`, input),
  updateRunItem: (runId: string, itemId: string, input: { regularMinutes: number; overtimeMinutes: number }) => apiClient.patch<PayrollRunDetail>(`${base}/payroll-runs/${runId}/items/${itemId}`, input),
  approveRun: (id: string) => apiClient.post<PayrollRunDetail>(`${base}/payroll-runs/${id}/approve`),
  payRun: (id: string) => apiClient.post<PayrollRunDetail>(`${base}/payroll-runs/${id}/pay`, {}),
  deleteRun: (id: string) => apiClient.delete<void>(`${base}/payroll-runs/${id}`),

  schedule: (week?: string) => apiClient.get<WeekSchedule>(`${base}/schedule`, { query: { week } }),
  createShift: (input: Record<string, unknown>) => apiClient.post<{ shift: unknown; warning: string | null }>(`${base}/shifts`, input),
  updateShift: (id: string, input: Record<string, unknown>) => apiClient.patch(`${base}/shifts/${id}`, input),
  deleteShift: (id: string) => apiClient.delete<void>(`${base}/shifts/${id}`),
  copyWeek: (fromWeek: string, toWeek: string) => apiClient.post<{ created: number; skipped: number }>(`${base}/shifts/copy-week`, { fromWeek, toWeek }),

  timesheets: (week?: string) => apiClient.get<WeekTimesheets>(`${base}/timesheets`, { query: { week } }),
  createTimeEntry: (input: Record<string, unknown>) => apiClient.post(`${base}/time-entries`, input),
  updateTimeEntry: (id: string, input: Record<string, unknown>) => apiClient.patch(`${base}/time-entries/${id}`, input),
  decideTime: (ids: string[], decision: 'APPROVED' | 'REJECTED') => apiClient.post<{ updated: number }>(`${base}/time-entries/decision`, { ids, decision }),

  leave: (query: Query = {}) => apiClient.get<LeaveRequest[]>(`${base}/leave`, { query }),
  createLeave: (input: Record<string, unknown>) => apiClient.post(`${base}/leave`, input),
  decideLeave: (id: string, decision: 'APPROVED' | 'DENIED' | 'CANCELLED', note?: string) => apiClient.post(`${base}/leave/${id}/decision`, { decision, note }),

  documents: (query: Query = {}) => apiClient.get<HrDocumentSummary[]>(`${base}/documents`, { query }),
  document: (id: string) => apiClient.get<HrDocument>(`${base}/documents/${id}`),
  createDocument: (input: Record<string, unknown>) => apiClient.post<HrDocument>(`${base}/documents`, input),
};
