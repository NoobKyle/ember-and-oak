import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { financeService } from '@/services/financeService';

type Query = Record<string, string | number | boolean | undefined | null>;

/** All finance data lives under one cache root so any posting refreshes every view. */
export const financeKeys = {
  all: ['finance'] as const,
  overview: (year?: number) => ['finance', 'overview', year ?? 'current'] as const,
  accounts: (q: Query) => ['finance', 'accounts', q] as const,
  journal: (q: Query) => ['finance', 'journal', q] as const,
  entry: (id: string) => ['finance', 'entry', id] as const,
  periods: ['finance', 'periods'] as const,
  period: (id: string) => ['finance', 'period', id] as const,
  depreciation: (month?: string) => ['finance', 'depreciation', month ?? 'current'] as const,
  bills: (q: Query) => ['finance', 'bills', q] as const,
  bill: (id: string) => ['finance', 'bill', id] as const,
  aging: (kind: 'ap' | 'ar', asOf?: string) => ['finance', 'aging', kind, asOf ?? 'today'] as const,
  customers: ['finance', 'customers'] as const,
  invoices: (q: Query) => ['finance', 'invoices', q] as const,
  invoice: (id: string) => ['finance', 'invoice', id] as const,
  report: (name: string, q: Query) => ['finance', 'report', name, q] as const,
  budgets: ['finance', 'budgets'] as const,
  budget: (id: string) => ['finance', 'budget', id] as const,
  bankAccounts: ['finance', 'bank-accounts'] as const,
  bankTxns: (accountId: string, q: Query) => ['finance', 'bank-txns', accountId, q] as const,
  uncleared: (accountId: string, to?: string) => ['finance', 'uncleared', accountId, to ?? ''] as const,
  suggestions: (txnId: string) => ['finance', 'suggestions', txnId] as const,
  reconciliations: ['finance', 'reconciliations'] as const,
  reconciliation: (id: string) => ['finance', 'reconciliation', id] as const,
};

/** Mutations invalidate finance data and the executive dashboard, which reads the same ledger. */
export function useFinanceMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: financeKeys.all });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      void client.invalidateQueries({ queryKey: ['record'] });
    },
  });
}

export const useFinanceOverview = (year?: number) =>
  useQuery({ queryKey: financeKeys.overview(year), queryFn: () => financeService.overview(year), placeholderData: keepPreviousData });

export const useAccounts = (q: Query = {}) => useQuery({ queryKey: financeKeys.accounts(q), queryFn: () => financeService.accounts(q), staleTime: 60_000 });

export const useJournal = (q: Query) =>
  useQuery({ queryKey: financeKeys.journal(q), queryFn: () => financeService.journal(q), placeholderData: keepPreviousData });

export const useJournalEntry = (id?: string) =>
  useQuery({ queryKey: financeKeys.entry(id ?? ''), queryFn: () => financeService.entry(id!), enabled: Boolean(id) });

export const usePeriods = () => useQuery({ queryKey: financeKeys.periods, queryFn: financeService.periods });
export const usePeriod = (id: string) => useQuery({ queryKey: financeKeys.period(id), queryFn: () => financeService.period(id) });
export const useDepreciation = (month?: string) => useQuery({ queryKey: financeKeys.depreciation(month), queryFn: () => financeService.depreciation(month) });

export const useBills = (q: Query) => useQuery({ queryKey: financeKeys.bills(q), queryFn: () => financeService.bills(q), placeholderData: keepPreviousData });
export const useBill = (id?: string) => useQuery({ queryKey: financeKeys.bill(id ?? ''), queryFn: () => financeService.bill(id!), enabled: Boolean(id) });
export const usePayablesAging = (asOf?: string) => useQuery({ queryKey: financeKeys.aging('ap', asOf), queryFn: () => financeService.payablesAging(asOf) });

export const useCustomers = () => useQuery({ queryKey: financeKeys.customers, queryFn: financeService.customers });
export const useInvoices = (q: Query) => useQuery({ queryKey: financeKeys.invoices(q), queryFn: () => financeService.invoices(q), placeholderData: keepPreviousData });
export const useInvoice = (id?: string) => useQuery({ queryKey: financeKeys.invoice(id ?? ''), queryFn: () => financeService.invoice(id!), enabled: Boolean(id) });
export const useReceivablesAging = (asOf?: string) => useQuery({ queryKey: financeKeys.aging('ar', asOf), queryFn: () => financeService.receivablesAging(asOf) });

/** Generic report hook: `fetcher` is one of the financeService report functions. */
export function useReport<T>(name: string, q: Query, fetcher: (q: Query) => Promise<T>, enabled = true) {
  return useQuery({ queryKey: financeKeys.report(name, q), queryFn: () => fetcher(q), placeholderData: keepPreviousData, enabled });
}

export const useBudgets = () => useQuery({ queryKey: financeKeys.budgets, queryFn: financeService.budgets });
export const useBudget = (id: string) => useQuery({ queryKey: financeKeys.budget(id), queryFn: () => financeService.budget(id) });

export const useBankAccounts = () => useQuery({ queryKey: financeKeys.bankAccounts, queryFn: financeService.bankAccounts });
export const useBankTransactions = (accountId: string | undefined, q: Query = {}) =>
  useQuery({ queryKey: financeKeys.bankTxns(accountId ?? '', q), queryFn: () => financeService.bankTransactions(accountId!, q), enabled: Boolean(accountId) });
export const useUnclearedLines = (accountId: string | undefined, to?: string) =>
  useQuery({ queryKey: financeKeys.uncleared(accountId ?? '', to), queryFn: () => financeService.uncleared(accountId!, to), enabled: Boolean(accountId) });
export const useMatchSuggestions = (txnId: string | null) =>
  useQuery({ queryKey: financeKeys.suggestions(txnId ?? ''), queryFn: () => financeService.suggestions(txnId!), enabled: Boolean(txnId) });
export const useReconciliations = () => useQuery({ queryKey: financeKeys.reconciliations, queryFn: financeService.reconciliations });
export const useReconciliation = (id: string) => useQuery({ queryKey: financeKeys.reconciliation(id), queryFn: () => financeService.reconciliation(id) });

export const useVendorOptions = () => useQuery({ queryKey: ['finance', 'vendor-options'], queryFn: financeService.vendors, staleTime: 5 * 60_000 });
