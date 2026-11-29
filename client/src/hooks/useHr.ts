import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '@/services/hrService';

type Query = Record<string, string | number | boolean | undefined | null>;

export const hrKeys = {
  all: ['hr'] as const,
  overview: ['hr', 'overview'] as const,
  employees: (q: Query) => ['hr', 'employees', q] as const,
  employee: (id: string) => ['hr', 'employee', id] as const,
  runs: ['hr', 'runs'] as const,
  run: (id: string) => ['hr', 'run', id] as const,
  schedule: (week?: string) => ['hr', 'schedule', week ?? 'current'] as const,
  timesheets: (week?: string) => ['hr', 'timesheets', week ?? 'current'] as const,
  leave: (q: Query) => ['hr', 'leave', q] as const,
  documents: (q: Query) => ['hr', 'documents', q] as const,
  document: (id: string) => ['hr', 'document', id] as const,
};

/** HR changes can move the ledger (payroll) and the dashboard (approvals), so refresh all three. */
export function useHrMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: hrKeys.all });
      void client.invalidateQueries({ queryKey: ['finance'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export const useHrOverview = () => useQuery({ queryKey: hrKeys.overview, queryFn: hrService.overview });
export const useEmployees = (q: Query = {}) => useQuery({ queryKey: hrKeys.employees(q), queryFn: () => hrService.employees(q), placeholderData: keepPreviousData });
export const useEmployee = (id?: string) => useQuery({ queryKey: hrKeys.employee(id ?? ''), queryFn: () => hrService.employee(id!), enabled: Boolean(id) });
export const usePayrollRuns = () => useQuery({ queryKey: hrKeys.runs, queryFn: hrService.payrollRuns });
export const usePayrollRun = (id: string) => useQuery({ queryKey: hrKeys.run(id), queryFn: () => hrService.payrollRun(id) });
export const useSchedule = (week?: string) => useQuery({ queryKey: hrKeys.schedule(week), queryFn: () => hrService.schedule(week), placeholderData: keepPreviousData });
export const useTimesheets = (week?: string) => useQuery({ queryKey: hrKeys.timesheets(week), queryFn: () => hrService.timesheets(week), placeholderData: keepPreviousData });
export const useLeave = (q: Query = {}) => useQuery({ queryKey: hrKeys.leave(q), queryFn: () => hrService.leave(q) });
export const useHrDocuments = (q: Query = {}) => useQuery({ queryKey: hrKeys.documents(q), queryFn: () => hrService.documents(q), placeholderData: keepPreviousData });
export const useHrDocument = (id: string) => useQuery({ queryKey: hrKeys.document(id), queryFn: () => hrService.document(id) });
