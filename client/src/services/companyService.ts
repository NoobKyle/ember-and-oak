import type { CompanyProfile, DepartmentListQuery, DepartmentSummary } from '@/types';
import { apiClient } from './apiClient';

export const companyService = {
  getProfile: () => apiClient.get<CompanyProfile>('/company'),
  listDepartments: (query: DepartmentListQuery = {}) =>
    apiClient.get<DepartmentSummary[]>('/company/departments', { query }),
};
