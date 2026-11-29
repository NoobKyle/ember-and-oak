import type {
  EmployeeOps, ChecklistHistory, DailyReport, EquipmentReading, IncidentDetail, IncidentSummary, OpsOverview, OpsTask, RunDetail, RunSummary, SopDetail, SopSummary,
} from '@/features/operations/types';
import { apiClient } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;
type Body = Record<string, unknown>;

export const operationsService = {
  overview: () => apiClient.get<OpsOverview>('/operations/overview'),
  equipment: () => apiClient.get<EquipmentReading[]>('/operations/equipment'),

  sops: (query: Query = {}) => apiClient.get<SopSummary[]>('/operations/sops', { query }),
  sop: (id: string) => apiClient.get<SopDetail>(`/operations/sops/${id}`),
  createSop: (input: Body) => apiClient.post<SopDetail>('/operations/sops', input),
  updateSop: (id: string, input: Body) => apiClient.patch<SopDetail>(`/operations/sops/${id}`, input),
  reviseSop: (id: string, input: Body) => apiClient.post<SopDetail>(`/operations/sops/${id}/revisions`, input),
  updateDraft: (id: string, input: Body) => apiClient.patch<SopDetail>(`/operations/sops/${id}/draft`, input),
  submitSop: (id: string, actorEmployeeId: string) => apiClient.post<SopDetail>(`/operations/sops/${id}/submit`, { actorEmployeeId }),
  reviewSop: (id: string, input: Body) => apiClient.post<SopDetail>(`/operations/sops/${id}/review`, input),
  confirmSopReview: (id: string, actorEmployeeId: string) => apiClient.post<SopDetail>(`/operations/sops/${id}/confirm-review`, { actorEmployeeId }),
  archiveSop: (id: string, actorEmployeeId: string, reason?: string) => apiClient.post<SopDetail>(`/operations/sops/${id}/archive`, { actorEmployeeId, reason: reason || null }),
  restoreSop: (id: string, actorEmployeeId: string) => apiClient.post<SopDetail>(`/operations/sops/${id}/restore`, { actorEmployeeId }),

  runs: (date?: string) => apiClient.get<RunSummary[]>('/operations/checklists', { query: { date } }),
  run: (id: string) => apiClient.get<RunDetail>(`/operations/checklists/${id}`),
  updateItem: (runId: string, itemId: string, input: Body) => apiClient.patch<RunDetail>(`/operations/checklists/${runId}/items/${itemId}`, input),
  completeRun: (runId: string, input: Body) => apiClient.post<RunDetail>(`/operations/checklists/${runId}/complete`, input),
  raiseMaintenance: (runId: string, itemId: string, input: Body) => apiClient.post<{ maintenanceTaskId: string }>(`/operations/checklists/${runId}/items/${itemId}/maintenance`, input),
  history: (query: Query = {}) => apiClient.get<ChecklistHistory>('/operations/checklists/history', { query }),

  tasks: (query: Query = {}) => apiClient.get<OpsTask[]>('/operations/tasks', { query }),
  task: (id: string) => apiClient.get<OpsTask>(`/operations/tasks/${id}`),
  createTask: (input: Body) => apiClient.post<OpsTask>('/operations/tasks', input),
  updateTask: (id: string, input: Body) => apiClient.patch<OpsTask>(`/operations/tasks/${id}`, input),
  actOnTask: (id: string, input: Body) => apiClient.post<OpsTask>(`/operations/tasks/${id}/action`, input),

  person: (id: string) => apiClient.get<EmployeeOps>(`/operations/people/${id}`),
  dailyReport: (date: string) => apiClient.get<DailyReport>(`/operations/daily-report/${date}`),
  saveDailyNotes: (date: string, input: Body) => apiClient.put<DailyReport>(`/operations/daily-report/${date}`, input),

  incidents: (query: Query = {}) => apiClient.get<IncidentSummary[]>('/operations/incidents', { query }),
  incident: (id: string) => apiClient.get<IncidentDetail>(`/operations/incidents/${id}`),
  createIncident: (input: Body) => apiClient.post<IncidentDetail>('/operations/incidents', input),
  updateIncident: (id: string, input: Body) => apiClient.patch<IncidentDetail>(`/operations/incidents/${id}`, input),
  setIncidentStatus: (id: string, input: Body) => apiClient.post<IncidentDetail>(`/operations/incidents/${id}/status`, input),
};
