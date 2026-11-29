import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { operationsService } from '@/services/operationsService';

type Query = Record<string, string | number | boolean | undefined | null>;

export const operationsKeys = {
  all: ['operations'] as const,
  overview: ['operations', 'overview'] as const,
  sops: (q: Query) => ['operations', 'sops', q] as const,
  sop: (id: string) => ['operations', 'sop', id] as const,
  runs: (date?: string) => ['operations', 'runs', date ?? 'today'] as const,
  run: (id: string) => ['operations', 'run', id] as const,
  history: (q: Query) => ['operations', 'history', q] as const,
  tasks: (q: Query) => ['operations', 'tasks', q] as const,
  task: (id: string) => ['operations', 'task', id] as const,
  daily: (date: string) => ['operations', 'daily', date] as const,
  incidents: (q: Query) => ['operations', 'incidents', q] as const,
  incident: (id: string) => ['operations', 'incident', id] as const,
  person: (id: string) => ['operations', 'person', id] as const,
};

/** Operations changes can open maintenance, move the dashboard and generate reminders. */
export function useOperationsMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of [operationsKeys.all, ['inventory'], ['legal'], ['dashboard'], ['notifications'], ['finance']]) void client.invalidateQueries({ queryKey: key });
    },
  });
}

export const useOpsOverview = () => useQuery({ queryKey: operationsKeys.overview, queryFn: operationsService.overview });
export const useSops = (q: Query = {}) => useQuery({ queryKey: operationsKeys.sops(q), queryFn: () => operationsService.sops(q), placeholderData: keepPreviousData });
export const useSop = (id: string) => useQuery({ queryKey: operationsKeys.sop(id), queryFn: () => operationsService.sop(id), enabled: Boolean(id) });
export const useRuns = (date?: string) => useQuery({ queryKey: operationsKeys.runs(date), queryFn: () => operationsService.runs(date), placeholderData: keepPreviousData });
export const useRun = (id: string) => useQuery({ queryKey: operationsKeys.run(id), queryFn: () => operationsService.run(id), enabled: Boolean(id) });
export const useChecklistHistory = (q: Query = {}) => useQuery({ queryKey: operationsKeys.history(q), queryFn: () => operationsService.history(q), placeholderData: keepPreviousData });
export const useTasks = (q: Query = {}) => useQuery({ queryKey: operationsKeys.tasks(q), queryFn: () => operationsService.tasks(q), placeholderData: keepPreviousData });
export const useTask = (id: string | null) => useQuery({ queryKey: operationsKeys.task(id ?? ''), queryFn: () => operationsService.task(id!), enabled: Boolean(id) });
export const useDailyReport = (date: string) => useQuery({ queryKey: operationsKeys.daily(date), queryFn: () => operationsService.dailyReport(date), enabled: Boolean(date), placeholderData: keepPreviousData });
export const useIncidents = (q: Query = {}) => useQuery({ queryKey: operationsKeys.incidents(q), queryFn: () => operationsService.incidents(q), placeholderData: keepPreviousData });
export const useIncident = (id: string) => useQuery({ queryKey: operationsKeys.incident(id), queryFn: () => operationsService.incident(id), enabled: Boolean(id) });
export const useEmployeeOps = (id: string) => useQuery({ queryKey: operationsKeys.person(id), queryFn: () => operationsService.person(id), enabled: Boolean(id) });
