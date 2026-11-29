import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { inventoryService } from '@/services/inventoryService';

type Query = Record<string, string | number | boolean | undefined | null>;

export const inventoryKeys = {
  all: ['inventory'] as const,
  overview: ['inventory', 'overview'] as const,
  items: (q: Query) => ['inventory', 'items', q] as const,
  item: (id: string) => ['inventory', 'item', id] as const,
  locations: ['inventory', 'locations'] as const,
  transactions: (q: Query) => ['inventory', 'transactions', q] as const,
  transaction: (id: string) => ['inventory', 'transaction', id] as const,
  alerts: ['inventory', 'alerts'] as const,
  valuation: (asOf?: string) => ['inventory', 'valuation', asOf ?? 'today'] as const,
  assets: (q: Query) => ['inventory', 'assets', q] as const,
  asset: (id: string) => ['inventory', 'asset', id] as const,
  maintenance: (q: Query) => ['inventory', 'maintenance', q] as const,
  maintenanceRecord: (id: string) => ['inventory', 'maintenance-record', id] as const,
};

/** Stock and asset changes move the ledger, procurement and the owner's action list, so refresh those too. */
export function useInventoryMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of [inventoryKeys.all, ['finance'], ['procurement'], ['dashboard'], ['record'], ['operations'], ['legal'], ['notifications']]) void client.invalidateQueries({ queryKey: key });
    },
  });
}

export const useInventoryOverview = () => useQuery({ queryKey: inventoryKeys.overview, queryFn: inventoryService.overview });
export const useStockItems = (q: Query = {}) => useQuery({ queryKey: inventoryKeys.items(q), queryFn: () => inventoryService.items(q), placeholderData: keepPreviousData });
export const useStockItem = (id: string) => useQuery({ queryKey: inventoryKeys.item(id), queryFn: () => inventoryService.item(id), enabled: Boolean(id) });
export const useLocations = () => useQuery({ queryKey: inventoryKeys.locations, queryFn: inventoryService.locations, staleTime: 5 * 60_000 });
export const useStockTransactions = (q: Query = {}) => useQuery({ queryKey: inventoryKeys.transactions(q), queryFn: () => inventoryService.transactions(q), placeholderData: keepPreviousData });
export const useStockTransaction = (id: string | null) => useQuery({ queryKey: inventoryKeys.transaction(id ?? ''), queryFn: () => inventoryService.transaction(id!), enabled: Boolean(id) });
export const useInventoryAlerts = () => useQuery({ queryKey: inventoryKeys.alerts, queryFn: inventoryService.alerts });
export const useValuation = (asOf?: string) => useQuery({ queryKey: inventoryKeys.valuation(asOf), queryFn: () => inventoryService.valuation(asOf), placeholderData: keepPreviousData });
export const useAssets = (q: Query = {}) => useQuery({ queryKey: inventoryKeys.assets(q), queryFn: () => inventoryService.assets(q), placeholderData: keepPreviousData });
export const useAsset = (id: string) => useQuery({ queryKey: inventoryKeys.asset(id), queryFn: () => inventoryService.asset(id), enabled: Boolean(id) });
export const useMaintenanceList = (q: Query = {}) => useQuery({ queryKey: inventoryKeys.maintenance(q), queryFn: () => inventoryService.maintenance(q), placeholderData: keepPreviousData });
export const useMaintenanceRecord = (id: string) => useQuery({ queryKey: inventoryKeys.maintenanceRecord(id), queryFn: () => inventoryService.maintenanceRecord(id), enabled: Boolean(id) });
