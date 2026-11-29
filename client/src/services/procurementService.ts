import type {
  CatalogItem,
  InvoiceDetail,
  InvoiceInput,
  InvoiceListItem,
  OrderInput,
  PaymentsSummary,
  PerformanceRow,
  PoDetail,
  PoSummary,
  ProcurementOverview,
  PurchaseRequest,
  VendorListItem,
  VendorProfile,
} from '@/features/procurement/types';
import { apiClient } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;
const base = '/procurement';
const v = (id: string) => `${base}/vendors/${id}`;
const o = (id: string) => `${base}/orders/${id}`;
const i = (id: string) => `${base}/invoices/${id}`;

export const procurementService = {
  overview: () => apiClient.get<ProcurementOverview>(`${base}/overview`),
  performance: () => apiClient.get<{ businessDate: string; from: string; rows: PerformanceRow[] }>(`${base}/performance`),

  vendors: (query: Query = {}) => apiClient.get<VendorListItem[]>(`${base}/vendors`, { query }),
  vendor: (id: string) => apiClient.get<VendorProfile>(v(id)),
  createVendor: (input: Record<string, unknown>) => apiClient.post<VendorProfile>(`${base}/vendors`, input),
  updateVendor: (id: string, input: Record<string, unknown>) => apiClient.patch<VendorProfile>(v(id), input),
  vendorStatus: (id: string, status: string, reason: string) => apiClient.post<VendorProfile>(`${v(id)}/status`, { status, reason }),
  addNote: (id: string, body: string) => apiClient.post<VendorProfile>(`${v(id)}/notes`, { body }),
  saveContract: (id: string, input: Record<string, unknown>, contractId?: string) =>
    contractId ? apiClient.put<VendorProfile>(`${v(id)}/contracts/${contractId}`, input) : apiClient.post<VendorProfile>(`${v(id)}/contracts`, input),
  saveItem: (id: string, input: Record<string, unknown>, itemId?: string) =>
    itemId ? apiClient.put<VendorProfile>(`${v(id)}/items/${itemId}`, input) : apiClient.post<VendorProfile>(`${v(id)}/items`, input),
  catalog: (id: string) => apiClient.get<Array<Omit<CatalogItem, 'account'> & { accountId: string }>>(`${v(id)}/items`),

  requests: (query: Query = {}) => apiClient.get<PurchaseRequest[]>(`${base}/requests`, { query }),
  createRequest: (input: Record<string, unknown>) => apiClient.post<PurchaseRequest>(`${base}/requests`, input),
  reviewRequest: (id: string, decision: 'APPROVED' | 'REJECTED', note?: string) => apiClient.post(`${base}/requests/${id}/review`, { decision, note }),
  convertRequest: (id: string, input: { vendorId?: string; expectedDate?: string } = {}) => apiClient.post<PoDetail>(`${base}/requests/${id}/convert`, input),

  orders: (query: Query = {}) => apiClient.get<PoSummary[]>(`${base}/orders`, { query }),
  order: (id: string) => apiClient.get<PoDetail>(o(id)),
  createOrder: (input: OrderInput) => apiClient.post<PoDetail>(`${base}/orders`, input),
  updateOrder: (id: string, input: OrderInput) => apiClient.put<PoDetail>(o(id), input),
  deleteOrder: (id: string) => apiClient.delete<void>(o(id)),
  submitOrder: (id: string) => apiClient.post<PoDetail>(`${o(id)}/submit`),
  approveOrder: (id: string, note?: string) => apiClient.post<PoDetail>(`${o(id)}/approve`, { note }),
  rejectOrder: (id: string, note: string) => apiClient.post<PoDetail>(`${o(id)}/reject`, { note }),
  markOrdered: (id: string) => apiClient.post<PoDetail>(`${o(id)}/order`),
  cancelOrder: (id: string, reason: string) => apiClient.post<PoDetail>(`${o(id)}/cancel`, { reason }),
  receive: (id: string, input: { receivedOn: string; receivedById?: string | null; notes?: string | null; lines: Array<{ poLineId: string; quantityReceived: number; quantityRejected: number; note?: string | null }> }) =>
    apiClient.post<PoDetail>(`${o(id)}/receipts`, input),
  invoiceDraft: (id: string) => apiClient.get<{ vendorId: string; purchaseOrderId: string; description: string; lines: InvoiceInput['lines'] }>(`${o(id)}/invoice-draft`),

  invoices: (query: Query = {}) => apiClient.get<InvoiceListItem[]>(`${base}/invoices`, { query }),
  invoice: (id: string) => apiClient.get<InvoiceDetail>(i(id)),
  createInvoice: (input: InvoiceInput) => apiClient.post<InvoiceDetail>(`${base}/invoices`, input),
  updateInvoice: (id: string, input: InvoiceInput) => apiClient.put<InvoiceDetail>(i(id), input),
  rematch: (id: string) => apiClient.post<InvoiceDetail>(`${i(id)}/match`),
  acceptIssue: (id: string, issueId: string, note: string) => apiClient.post<InvoiceDetail>(`${i(id)}/issues/${issueId}/accept`, { note }),
  approveInvoice: (id: string) => apiClient.post<InvoiceDetail>(`${i(id)}/approve`),
  voidInvoice: (id: string, reason: string) => apiClient.post<InvoiceDetail>(`${i(id)}/void`, { reason }),
  payInvoice: (id: string, input: { date: string; amountCents: number; method: string; reference?: string }) => apiClient.post<InvoiceDetail>(`${i(id)}/payments`, input),

  payments: () => apiClient.get<PaymentsSummary>(`${base}/payments`),
  batchPay: (input: { date: string; method: string; billIds: string[] }) => apiClient.post<{ paid: Array<{ id: string; billNumber: string; amountCents: number }>; totalCents: number }>(`${base}/payments/batch`, input),
};
