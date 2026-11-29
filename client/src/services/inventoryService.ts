import type {
  AssetDetail, AssetSummary, InventoryAlert, InventoryOverview, ItemDetail, ItemSummary, MaintenanceDetail, MaintenanceSummary,
  StorageLocation, TxnDetail, TxnSummary, Valuation,
} from '@/features/inventory/types';
import { apiClient } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;
type Body = Record<string, unknown>;

export const inventoryService = {
  overview: () => apiClient.get<InventoryOverview>('/inventory/overview'),
  items: (query: Query = {}) => apiClient.get<ItemSummary[]>('/inventory/items', { query }),
  item: (id: string) => apiClient.get<ItemDetail>(`/inventory/items/${id}`),
  createItem: (input: Body) => apiClient.post<ItemDetail>('/inventory/items', input),
  updateItem: (id: string, input: Body) => apiClient.patch<ItemDetail>(`/inventory/items/${id}`, input),
  locations: () => apiClient.get<StorageLocation[]>('/inventory/locations'),
  transactions: (query: Query = {}) => apiClient.get<TxnSummary[]>('/inventory/transactions', { query }),
  transaction: (id: string) => apiClient.get<TxnDetail>(`/inventory/transactions/${id}`),
  record: (input: Body) => apiClient.post<TxnDetail>('/inventory/transactions', input),
  count: (input: Body) => apiClient.post<{ matched: number; adjusted: number }>('/inventory/counts', input),
  review: (movementId: string, note: string) => apiClient.post(`/inventory/discrepancies/${movementId}/review`, { note }),
  alerts: () => apiClient.get<InventoryAlert[]>('/inventory/alerts'),
  reorder: (input: { orderDate: string; items: Array<{ itemId: string; packs: number }> }) =>
    apiClient.post<{ orders: Array<{ id: string; poNumber: string; vendor: string; totalCents: number; lines: number }> }>('/inventory/reorder', input),
  valuation: (asOf?: string) => apiClient.get<Valuation>('/inventory/valuation', { query: { asOf } }),

  assets: (query: Query = {}) => apiClient.get<AssetSummary[]>('/assets', { query }),
  asset: (id: string) => apiClient.get<AssetDetail>(`/assets/${id}`),
  createAsset: (input: Body) => apiClient.post<AssetDetail>('/assets', input),
  updateAsset: (id: string, input: Body) => apiClient.patch<AssetDetail>(`/assets/${id}`, input),

  maintenance: (query: Query = {}) => apiClient.get<MaintenanceSummary[]>('/operations/maintenance', { query }),
  maintenanceRecord: (id: string) => apiClient.get<MaintenanceDetail>(`/operations/maintenance/${id}`),
  createMaintenance: (input: Body) => apiClient.post<MaintenanceDetail>('/operations/maintenance', input),
  updateMaintenance: (id: string, input: Body) => apiClient.patch<MaintenanceDetail>(`/operations/maintenance/${id}`, input),
  /** Records what was done and its cost (vendor invoice, card or warranty). */
  completeMaintenance: (id: string, input: Body) => apiClient.post<MaintenanceDetail>(`/operations/maintenance/${id}/resolve`, input),
  transitionMaintenance: (id: string, input: Body) => apiClient.post<MaintenanceDetail>(`/operations/maintenance/${id}/transition`, input),
};
