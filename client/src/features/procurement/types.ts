/** Response shapes for /api/procurement. Money is integer cents. */

export type PoStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
export type MatchStatus = 'NOT_REQUIRED' | 'MATCHED' | 'EXCEPTION' | 'OVERRIDDEN';
export type IssueType = 'PRICE' | 'QUANTITY' | 'DUPLICATE' | 'MISSING_PO';

export interface BillSummary {
  id: string;
  billNumber: string;
  vendor: { id: string; name: string; paymentTerms: string };
  description: string;
  issueDate: string;
  dueDate: string;
  amountCents: number;
  paidCents: number;
  balanceCents: number;
  status: string;
  isOverdue: boolean;
  daysPastDue: number;
  paidOn: string | null;
}

export interface PoSummary {
  id: string;
  poNumber: string;
  vendor: { id: string; name: string };
  orderDate: string;
  expectedDate: string;
  status: PoStatus;
  totalCents: number;
  lineCount: number;
  receivedPct: number;
  isLate: boolean;
  daysLate: number;
}

export interface ProcurementOverview {
  businessDate: string;
  counts: { activeVendors: number; onHold: number; requestsToReview: number; posToApprove: number; openPos: number; openPoValueCents: number; lateDeliveries: number; exceptions: number };
  payables: { outstandingCents: number; overdueCents: number; overdueCount: number; dueSoonCents: number };
  exceptions: Array<{ id: string; billNumber: string; vendor: { id: string; name: string }; issueDate: string; amountCents: number; issues: Array<{ type: IssueType; message: string }> }>;
  deliveries: PoSummary[];
  upcomingPayments: BillSummary[];
  spend: { from: string; to: string; totalCents: number; byVendor: Array<{ id: string; name: string; cents: number }> };
  concentration: { totalCents: number; top: { id: string; name: string; sharePct: number } | null; hhi: number; level: 'LOW' | 'MODERATE' | 'HIGH'; flagged: Array<{ id: string; name: string; sharePct: number }> };
}

export interface VendorListItem {
  id: string;
  vendorNumber: string;
  name: string;
  category: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  paymentTerms: string;
  contractStatus: string;
  contractEndDate: string | null;
  status: 'ACTIVE' | 'ON_HOLD' | 'INACTIVE';
  requiresPo: boolean;
  outstandingCents: number;
  spend12mCents: number;
}

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  unit: string;
  unitPriceCents: number;
  isActive: boolean;
  account: { id: string; code: string; name: string };
}

export interface VendorProfile {
  id: string;
  vendorNumber: string;
  name: string;
  category: string;
  status: 'ACTIVE' | 'ON_HOLD' | 'INACTIVE';
  statusReason: string | null;
  paymentTerms: string;
  accountNumber: string | null;
  taxIdRef: string | null;
  w9OnFile: boolean;
  requiresPo: boolean;
  notes: string | null;
  contact: { name: string | null; email: string | null; phone: string | null; website: string | null; addressLine1: string | null; city: string | null; state: string | null; postalCode: string | null };
  contract: { status: string; startDate: string | null; endDate: string | null };
  totals: { lifetimeCents: number; last12mCents: number; outstandingCents: number; overdueCents: number; invoices: number; purchaseOrders: number };
  policies: Array<{ id: string; policyNumber: string; title: string; expiresOn: string; premiumCents: number; status: string }>;
  contracts: Array<{ id: string; contractNumber: string | null; title: string; type: string; startDate: string; endDate: string | null; autoRenew: boolean; annualValueCents: number | null; terms: string | null; status: string }>;
  purchaseOrders: PoSummary[];
  invoices: Array<BillSummary & { matchStatus: MatchStatus }>;
  payments: Array<{ id: string; billId: string; billNumber: string; date: string; amountCents: number; method: string; entry: { id: string; number: string } }>;
  items: CatalogItem[];
  notesLog: Array<{ id: string; date: string; author: string; body: string }>;
  documents: Array<{ id: string; title: string; category: string; expiresAt: string | null }>;
  assets: Array<{ id: string; assetTag: string; name: string; category: string; purchaseDate: string; costCents: number; status: string; warrantyExpiresOn: string | null }>;
  service: Array<{ id: string; type: string; title: string; status: string; dueDate: string; completedOn: string | null; costCents: number | null; asset: { id: string; assetTag: string } | null }>;
  stockItems: Array<{ id: string; sku: string; name: string; unit: string }>;
}

export interface PurchaseRequest {
  id: string;
  requestNumber: string;
  requestedBy: { id: string; name: string; jobTitle: string };
  vendor: { id: string; name: string } | null;
  requestedOn: string;
  neededBy: string | null;
  justification: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CONVERTED';
  reviewNote: string | null;
  reviewedOn: string | null;
  purchaseOrder: { id: string; poNumber: string; status: PoStatus } | null;
  lines: Array<{ id: string; itemId: string | null; description: string; quantity: number; estUnitCents: number }>;
  estimatedCents: number;
}

export interface PoLine {
  id: string;
  itemId: string | null;
  description: string;
  unit: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  receivedQty: number;
  invoicedQty: number;
  openQty: number;
  account: { id: string; code: string; name: string };
}

export interface PoDetail extends PoSummary {
  vendor: { id: string; name: string; paymentTerms: string; status: string; email: string | null };
  notes: string | null;
  reviewNote: string | null;
  cancelledReason: string | null;
  lines: PoLine[];
  receipts: Array<{ id: string; receiptNumber: string; receivedOn: string; receivedBy: string | null; notes: string | null; onTime: boolean; lines: Array<{ poLineId: string; quantityReceived: number; quantityRejected: number; note: string | null }> }>;
  invoices: Array<{ id: string; billNumber: string; issueDate: string; amountCents: number; status: string; matchStatus: MatchStatus; accrualEntry: { id: string; number: string } | null }>;
  requests: Array<{ id: string; requestNumber: string; requestedBy: string | null }>;
  timeline: Array<{ label: string; date: string }>;
}

export interface InvoiceListItem extends BillSummary {
  matchStatus: MatchStatus;
  openIssues: number;
  issueTypes: IssueType[];
  purchaseOrder: { id: string; poNumber: string } | null;
}

export interface MatchIssue {
  id: string;
  type: IssueType;
  poLineId: string | null;
  expected: string | null;
  actual: string | null;
  varianceCents: number;
  message: string;
  resolution: 'OPEN' | 'ACCEPTED' | 'CORRECTED';
  note: string | null;
  resolvedOn: string | null;
}

export interface InvoiceDetail extends BillSummary {
  vendor: { id: string; name: string; paymentTerms: string; requiresPo: boolean };
  memo: string | null;
  approvedBy: string | null;
  matchStatus: MatchStatus;
  overrideReason: string | null;
  purchaseOrder: { id: string; poNumber: string; status: PoStatus; totalCents: number; orderDate: string } | null;
  invoiceLines: Array<{ id: string; poLineId: string | null; accountId: string; description: string; quantity: number | null; unitPriceCents: number | null; amountCents: number }>;
  comparison: Array<{
    poLineId: string; description: string; unit: string; orderedQty: number; poUnitCents: number; receivedQty: number; invoicedElsewhere: number;
    billedQty: number; billedUnitCents: number | null; billedAmountCents: number; priceOk: boolean; quantityOk: boolean;
  }>;
  extras: Array<{ id: string; description: string; amountCents: number; quantity: number | null; unitPriceCents: number | null }>;
  issues: MatchIssue[];
  payments: Array<{ id: string; date: string; amountCents: number; method: string; reference: string | null; entryId: string }>;
  entries: Array<{ id: string; number: string; date: string; memo: string }>;
}

export interface PaymentsSummary {
  businessDate: string;
  outstanding: BillSummary[];
  overdue: BillSummary[];
  upcoming: BillSummary[];
  totals: { outstandingCents: number; overdueCents: number; upcomingCents: number };
  history: Array<{ id: string; date: string; amountCents: number; method: string; reference: string | null; bill: { id: string; billNumber: string }; vendor: { id: string; name: string; paymentTerms: string }; entry: { id: string; number: string } }>;
}

export interface PerformanceRow {
  id: string;
  vendorNumber: string;
  name: string;
  category: string;
  status: string;
  requiresPo: boolean;
  spendLifetimeCents: number;
  spend12mCents: number;
  sharePct: number;
  supplierSharePct: number | null;
  purchaseOrders: number;
  deliveries: number;
  avgLeadDays: number | null;
  lateDeliveries: number;
  onTimePct: number | null;
  discrepancies: number;
  openDiscrepancies: number;
  discrepanciesByType: Partial<Record<IssueType, number>>;
  contractStatus: string;
  contractEndDate: string | null;
  contractDaysLeft: number | null;
}

export interface InvoiceInput {
  vendorId: string;
  purchaseOrderId?: string | null;
  billNumber: string;
  issueDate: string;
  dueDate?: string | null;
  description: string;
  memo?: string | null;
  lines: Array<{ poLineId?: string | null; accountId?: string; description: string; quantity?: number | null; unitPriceCents?: number | null; amountCents?: number }>;
}

export interface OrderInput {
  vendorId: string;
  orderDate: string;
  expectedDate: string;
  notes?: string | null;
  lines: Array<{ itemId?: string | null; description: string; unit?: string; quantity: number; unitPriceCents: number }>;
}
