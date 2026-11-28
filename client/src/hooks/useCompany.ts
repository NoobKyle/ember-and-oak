import { useQuery } from '@tanstack/react-query';
import { companyService } from '@/services/companyService';
import type { DepartmentListQuery } from '@/types';

export const companyKeys = {
  profile: ['company', 'profile'] as const,
  departments: (query: DepartmentListQuery) => ['company', 'departments', query] as const,
};

export function useCompany() {
  return useQuery({
    queryKey: companyKeys.profile,
    queryFn: companyService.getProfile,
    staleTime: 5 * 60_000,
  });
}

export function useDepartments(query: DepartmentListQuery = {}) {
  return useQuery({
    queryKey: companyKeys.departments(query),
    queryFn: () => companyService.listDepartments(query),
  });
}
