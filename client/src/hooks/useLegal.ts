import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { legalService } from '@/services/legalService';

type Query = Record<string, string | number | boolean | undefined | null>;

export const legalKeys = {
  all: ['legal'] as const,
  overview: ['legal', 'overview'] as const,
  calendar: (q: Query) => ['legal', 'calendar', q] as const,
  records: (q: Query) => ['legal', 'records', q] as const,
  record: (id: string) => ['legal', 'record', id] as const,
  inspections: ['legal', 'inspections'] as const,
  inspection: (id: string) => ['legal', 'inspection', id] as const,
  contracts: (q: Query) => ['legal', 'contracts', q] as const,
  contract: (id: string) => ['legal', 'contract', id] as const,
  policies: (past: boolean) => ['legal', 'policies', past] as const,
  policy: (id: string) => ['legal', 'policy', id] as const,
  filing: (id: string) => ['legal', 'filing', id] as const,
  documents: (q: Query) => ['legal', 'documents', q] as const,
  document: (id: string) => ['legal', 'document', id] as const,
};

/** Compliance changes reschedule reminders and the owner's action list. */
export function useLegalMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of [legalKeys.all, ['operations'], ['procurement'], ['dashboard'], ['notifications']]) void client.invalidateQueries({ queryKey: key });
    },
  });
}

export const useLegalOverview = () => useQuery({ queryKey: legalKeys.overview, queryFn: legalService.overview });
export const useCalendar = (q: Query = {}) => useQuery({ queryKey: legalKeys.calendar(q), queryFn: () => legalService.calendar(q), placeholderData: keepPreviousData });
export const useLegalRecords = (q: Query = {}) => useQuery({ queryKey: legalKeys.records(q), queryFn: () => legalService.records(q), placeholderData: keepPreviousData });
export const useLegalRecord = (id: string) => useQuery({ queryKey: legalKeys.record(id), queryFn: () => legalService.record(id), enabled: Boolean(id) });
export const useInspections = () => useQuery({ queryKey: legalKeys.inspections, queryFn: legalService.inspections });
export const useInspection = (id: string) => useQuery({ queryKey: legalKeys.inspection(id), queryFn: () => legalService.inspection(id), enabled: Boolean(id) });
export const useContracts = (q: Query = {}) => useQuery({ queryKey: legalKeys.contracts(q), queryFn: () => legalService.contracts(q), placeholderData: keepPreviousData });
export const useContract = (id: string) => useQuery({ queryKey: legalKeys.contract(id), queryFn: () => legalService.contract(id), enabled: Boolean(id) });
export const usePolicies = (past = false) => useQuery({ queryKey: legalKeys.policies(past), queryFn: () => legalService.policies(past) });
export const usePolicy = (id: string) => useQuery({ queryKey: legalKeys.policy(id), queryFn: () => legalService.policy(id), enabled: Boolean(id) });
export const useFiling = (id: string) => useQuery({ queryKey: legalKeys.filing(id), queryFn: () => legalService.filing(id), enabled: Boolean(id) });
export const useDocuments = (q: Query = {}) => useQuery({ queryKey: legalKeys.documents(q), queryFn: () => legalService.documents(q), placeholderData: keepPreviousData });
export const useDocument = (id: string) => useQuery({ queryKey: legalKeys.document(id), queryFn: () => legalService.document(id), enabled: Boolean(id) });
