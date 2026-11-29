export type StockStatus = 'OUT' | 'REORDER' | 'LOW' | 'OK';
export type InventoryCategory = 'COFFEE_TEA' | 'DAIRY' | 'FOOD' | 'PACKAGING' | 'BEVERAGE_SUPPLIES' | 'CLEANING';
export type TxnType = 'OPENING' | 'RECEIPT' | 'CONSUMPTION' | 'ADJUSTMENT' | 'DAMAGE' | 'EXPIRED' | 'TRANSFER' | 'COST_ADJUSTMENT';
export type AlertType = 'LOW_STOCK' | 'REORDER' | 'UNUSUAL_CONSUMPTION' | 'EXPIRED' | 'DISCREPANCY';
export type MaintenanceType = 'REQUEST' | 'PREVENTIVE' | 'REPAIR' | 'INSPECTION' | 'WARRANTY_CLAIM';

export interface EntryRef { id: string; entryNumber: number }
export interface Named { id: string; name: string }

export interface ItemSummary {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  packSize: number;
  purchaseUnit: string;
  vendor: Named | null;
  location: Named;
  valuation: 'ASSET' | 'EXPENSED';
  onHand: number;
  onOrder: number;
  reorderPoint: number;
  parLevel: number;
  unitCostCents: number;
  valueCents: number;
  lastPurchaseDate: string | null;
  shelfLifeDays: number | null;
  isActive: boolean;
  status: StockStatus;
}

export interface MovementRow {
  id: string;
  date: string;
  type: TxnType;
  number: string;
  transactionId: string;
  memo: string;
  reason: string | null;
  location: string;
  qtyDelta: number;
  valueDeltaCents: number;
  unitCostCents: number;
  qtyAfter: number;
  valueAfterCents: number;
  expiresOn: string | null;
  expectedQty: number | null;
  countedQty: number | null;
  reviewedAt: string | null;
  reviewedNote: string | null;
  entry: EntryRef | null;
  by: string | null;
}

export interface ItemDetail extends ItemSummary {
  notes: string | null;
  defaultLocationId: string;
  vendorId: string | null;
  purchaseItem: { id: string; sku: string; unit: string; unitPriceCents: number } | null;
  cogsAccount: { id: string; code: string; name: string } | null;
  balances: Array<{ locationId: string; name: string; qty: number }>;
  openOrders: Array<{ poId: string; poNumber: string; expectedDate: string; units: number }>;
  history: MovementRow[];
  purchases: MovementRow[];
}

export interface StorageLocation { id: string; code: string; name: string; type: string; itemCount: number }

export interface TxnSummary {
  id: string;
  number: string;
  type: TxnType;
  date: string;
  memo: string;
  by: string | null;
  itemCount: number;
  itemNames: string[];
  valueCents: number;
  entry: EntryRef | null;
  billId: string | null;
  goodsReceiptId: string | null;
}

export interface TxnDetail extends TxnSummary {
  movements: Array<{
    id: string; item: { id: string; sku: string; name: string; unit: string; valuation: string }; location: string;
    qtyDelta: number; valueDeltaCents: number; unitCostCents: number; reason: string | null; expiresOn: string | null;
    expectedQty: number | null; countedQty: number | null; reviewedAt: string | null; reviewedNote: string | null;
  }>;
  journal: Array<{ code: string; name: string; debitCents: number; creditCents: number }>;
  purchaseOrder: { id: string; poNumber: string; receiptNumber: string } | null;
  bill: { id: string; billNumber: string } | null;
}

export interface InventoryAlert {
  id: string;
  type: AlertType;
  severity: 'high' | 'medium' | 'low';
  item: Pick<ItemSummary, 'id' | 'sku' | 'name' | 'unit' | 'category' | 'vendor' | 'onHand' | 'onOrder' | 'reorderPoint' | 'parLevel' | 'packSize' | 'purchaseUnit' | 'valuation'>;
  title: string;
  detail: string;
  valueCents: number | null;
  suggestedPacks: number | null;
  movementId: string | null;
  date: string | null;
}

export interface Reconciliation {
  glCents: number;
  subledgerCents: number;
  receivedNotInvoicedCents: number;
  invoicedNotStockedCents: number;
  unexplainedCents: number;
  ties: boolean;
  pending: Array<{ poId: string; poNumber: string; description: string; quantity: number; cents: number }>;
  unstocked: Array<{ billId: string; billNumber: string; vendor: string; cents: number }>;
  cutover: string | null;
}

export interface InventoryOverview {
  businessDate: string;
  inventoryValueCents: number;
  itemCount: number;
  expensedItemCount: number;
  needsReorder: number;
  byCategory: Array<{ category: InventoryCategory; valueCents: number }>;
  alertCounts: Partial<Record<AlertType, number>>;
  topAlerts: InventoryAlert[];
  reconciliation: Reconciliation;
  recent: TxnSummary[];
  assets: { count: number; costCents: number; accumulatedCents: number; bookValueCents: number; monthlyDepreciationCents: number };
  maintenance: { open: number; overdue: number };
}

export interface ValuationTxn {
  id: string; number: string; type: TxnType; date: string; memo: string; by: string | null; items: number; valueCents: number;
  quantityLines: Array<{ sku: string; name: string; qtyDelta: number; unit: string; valueDeltaCents: number }>;
  purchaseOrder: { id: string; poNumber: string; vendor: string } | null;
}

export interface Valuation {
  asOf: string;
  method: 'WEIGHTED_AVERAGE';
  totalCents: number;
  byCategory: Array<{ category: InventoryCategory; valueCents: number }>;
  series: Array<{ date: string; valueCents: number }>;
  cogsByMonth: Array<{ month: string; totalCents: number; byCategory: Partial<Record<InventoryCategory, number>>; shrinkCents: number }>;
  purchases: ValuationTxn[];
  adjustments: ValuationTxn[];
  reconciliation: Reconciliation | null;
}

// ── Fixed assets ──

export interface AssetSummary {
  id: string;
  assetTag: string;
  name: string;
  category: string;
  location: string | null;
  condition: string;
  status: string;
  purchaseDate: string;
  costCents: number;
  salvageCents: number;
  usefulLifeMonths: number;
  accumulatedCents: number;
  bookValueCents: number;
  monthlyCents: number;
  monthsRemaining: number;
  fullyDepreciated: boolean;
  warrantyExpiresOn: string | null;
  warrantyDaysLeft: number | null;
  vendor: Named | null;
  openMaintenance: number;
}

export interface ScheduleRow { month: string; amountCents: number; accumulatedCents: number; bookValueCents: number; posted: boolean; entry: EntryRef | null }

export type MaintenanceMove = 'assign' | 'start' | 'waitingParts' | 'resolve' | 'close' | 'reopen' | 'cancel';
type Person = { id: string; name: string; jobTitle?: string; role?: string | null };

export interface MaintenanceSummary {
  id: string;
  requestNumber?: string | null;
  reportedOn?: string | null;
  requestedBy?: Person | null;
  assignedTo?: Person | null;
  statusNote?: string | null;
  type: MaintenanceType;
  title: string;
  status: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate: string;
  isOverdue?: boolean;
  daysOverdue?: number;
  completedOn: string | null;
  costCents: number | null;
  costMethod: string | null;
  claimStatus: string | null;
  inspectionResult: string | null;
  recurrence?: string | null;
  asset?: { id: string; assetTag: string; name: string } | null;
  vendor: Named | null;
}

export interface AssetDetail {
  id: string;
  assetTag: string;
  name: string;
  category: string;
  make: string | null;
  model: string | null;
  serialNumber: string | null;
  location: string | null;
  condition: string;
  status: string;
  notes: string | null;
  purchaseDate: string;
  inServiceDate: string;
  depreciationStart: string;
  depreciationMethod: string;
  costCents: number;
  salvageCents: number;
  usefulLifeMonths: number;
  accumulatedCents: number;
  bookValueCents: number;
  monthsPosted: number;
  monthsRemaining: number;
  nextMonthCents: number;
  costLocked: boolean;
  startLocked: boolean;
  warrantyExpiresOn: string | null;
  warrantyActive: boolean;
  warrantyDaysLeft: number | null;
  vendor: Named | null;
  loan: { id: string; lender: string } | null;
  account: { id: string; code: string; name: string } | null;
  bill: { id: string; billNumber: string; status: string; amountCents: number } | null;
  maintenanceCostCents: number;
  schedule: ScheduleRow[];
  maintenance: MaintenanceSummary[];
  readings: Array<{ runId: string; date: string; label: string; value: number | null; unit: string | null; min: number | null; max: number | null; outOfRange: boolean; at: string | null; note: string | null }>;
  incidents: Array<{ id: string; number: string; title: string; status: string; severity: string; occurredAt: string }>;
}

export interface MaintenanceDetail {
  id: string;
  type: MaintenanceType;
  title: string;
  description: string | null;
  status: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate: string;
  isOverdue: boolean;
  recurrence: string | null;
  reportedOn: string | null;
  requestedBy: Named | null;
  completedOn: string | null;
  resolution: string | null;
  costCents: number | null;
  costMethod: string | null;
  inspectionResult: string | null;
  claimStatus: string | null;
  claimRef: string | null;
  recoveredCents: number | null;
  asset: { id: string; assetTag: string; name: string; status: string; warrantyExpiresOn: string | null; warrantyActive: boolean } | null;
  vendor: Named | null;
  bill: { id: string; billNumber: string; status: string; amountCents: number } | null;
  entry: EntryRef | null;
  followUps: Array<{ id: string; title: string; status: string; dueDate: string }>;
  followUpOf: { id: string; title: string } | null;
  requestNumber: string | null;
  assignedTo: Person | null;
  statusNote: string | null;
  resolvedOn: string | null;
  closedOn: string | null;
  closedBy: Person | null;
  moves: MaintenanceMove[];
  history: Array<{ at: string; summary: string }>;
  incidents: Array<{ id: string; number: string; title: string; status: string }>;
}
