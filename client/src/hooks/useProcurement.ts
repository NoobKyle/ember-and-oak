import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { procurementService } from '@/services/procurementService';

type Query = Record<string, string | number | boolean | undefined | null>;

export const procurementKeys = {
  all: ['procurement'] as const,
  overview: ['procurement', 'overview'] as const,
  performance: ['procurement', 'performance'] as const,
  vendors: (q: Query) => ['procurement', 'vendors', q] as const,
  vendor: (id: string) => ['procurement', 'vendor', id] as const,
  catalog: (id: string) => ['procurement', 'catalog', id] as const,
  requests: (q: Query) => ['procurement', 'requests', q] as const,
  orders: (q: Query) => ['procurement', 'orders', q] as const,
  order: (id: string) => ['procurement', 'order', id] as const,
  invoices: (q: Query) => ['procurement', 'invoices', q] as const,
  invoice: (id: string) => ['procurement', 'invoice', id] as const,
  payments: ['procurement', 'payments'] as const,
};

/** Procurement changes move AP and cash (Finance) and the owner's action list, so refresh those too. */
export function useProcurementMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: procurementKeys.all });
      void client.invalidateQueries({ queryKey: ['finance'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export const useProcurementOverview = () => useQuery({ queryKey: procurementKeys.overview, queryFn: procurementService.overview });
export const useVendorPerformance = () => useQuery({ queryKey: procurementKeys.performance, queryFn: procurementService.performance });
export const useVendors = (q: Query = {}) => useQuery({ queryKey: procurementKeys.vendors(q), queryFn: () => procurementService.vendors(q), placeholderData: keepPreviousData });
export const useVendor = (id: string) => useQuery({ queryKey: procurementKeys.vendor(id), queryFn: () => procurementService.vendor(id) });
export const useCatalog = (id?: string) => useQuery({ queryKey: procurementKeys.catalog(id ?? ''), queryFn: () => procurementService.catalog(id!), enabled: Boolean(id) });
export const usePurchaseRequests = (q: Query = {}) => useQuery({ queryKey: procurementKeys.requests(q), queryFn: () => procurementService.requests(q), placeholderData: keepPreviousData });
export const usePurchaseOrders = (q: Query = {}) => useQuery({ queryKey: procurementKeys.orders(q), queryFn: () => procurementService.orders(q), placeholderData: keepPreviousData });
export const usePurchaseOrder = (id: string) => useQuery({ queryKey: procurementKeys.order(id), queryFn: () => procurementService.order(id), enabled: Boolean(id) });
export const useVendorInvoices = (q: Query = {}) => useQuery({ queryKey: procurementKeys.invoices(q), queryFn: () => procurementService.invoices(q), placeholderData: keepPreviousData });
export const useVendorInvoice = (id: string) => useQuery({ queryKey: procurementKeys.invoice(id), queryFn: () => procurementService.invoice(id), enabled: Boolean(id) });
export const useVendorPayments = () => useQuery({ queryKey: procurementKeys.payments, queryFn: procurementService.payments });
