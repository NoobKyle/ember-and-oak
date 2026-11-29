import type {
  CalendarEntry, Contract, ContractDetail, DocumentDetail, DocumentSummary, Filing, Inspection, LegalOverview, LegalRecord, LegalRecordDetail, Policy, PolicyDetail,
} from '@/features/legal/types';
import { apiClient } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;
type Body = Record<string, unknown>;

export const legalService = {
  overview: () => apiClient.get<LegalOverview>('/legal/overview'),
  calendar: (query: Query = {}) => apiClient.get<CalendarEntry[]>('/legal/calendar', { query }),
  records: (query: Query = {}) => apiClient.get<LegalRecord[]>('/legal/records', { query }),
  record: (id: string) => apiClient.get<LegalRecordDetail>(`/legal/records/${id}`),
  createRecord: (input: Body) => apiClient.post<LegalRecordDetail>('/legal/records', input),
  renewRecord: (id: string, input: Body) => apiClient.post<LegalRecordDetail>(`/legal/records/${id}/renew`, input),
  inspections: () => apiClient.get<Inspection[]>('/legal/inspections'),
  inspection: (id: string) => apiClient.get<Inspection>(`/legal/inspections/${id}`),
  createInspection: (input: Body) => apiClient.post<Inspection>('/legal/inspections', input),
  correctViolation: (id: string, index: number, correctedOn: string) => apiClient.post<Inspection>(`/legal/inspections/${id}/correct`, { index, correctedOn }),
  contracts: (query: Query = {}) => apiClient.get<Contract[]>('/legal/contracts', { query }),
  contract: (id: string) => apiClient.get<ContractDetail>(`/legal/contracts/${id}`),
  createContract: (input: Body) => apiClient.post<ContractDetail>('/legal/contracts', input),
  renewContract: (id: string, input: Body) => apiClient.post<ContractDetail>(`/legal/contracts/${id}/renew`, input),
  policies: (includePast = false) => apiClient.get<Policy[]>('/legal/insurance', { query: { includePast } }),
  policy: (id: string) => apiClient.get<PolicyDetail>(`/legal/insurance/${id}`),
  renewPolicy: (id: string, input: Body) => apiClient.post<PolicyDetail>(`/legal/insurance/${id}/renew`, input),
  filing: (id: string) => apiClient.get<Filing>(`/legal/compliance/${id}`),
  createFiling: (input: Body) => apiClient.post<Filing>('/legal/compliance', input),
  completeFiling: (id: string, input: Body) => apiClient.post<Filing>(`/legal/compliance/${id}/complete`, input),
  documents: (query: Query = {}) => apiClient.get<DocumentSummary[]>('/documents', { query }),
  document: (id: string) => apiClient.get<DocumentDetail>(`/documents/${id}`),
};
