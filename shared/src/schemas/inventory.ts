import { z } from 'zod';
import {
  ASSET_CATEGORIES, ASSET_CONDITIONS, ASSET_STATUSES, INSPECTION_RESULTS, INVENTORY_CATEGORIES, INVENTORY_VALUATIONS,
  MAINTENANCE_COST_METHODS, MAINTENANCE_TYPES, TASK_PRIORITIES, WARRANTY_CLAIM_STATUSES,
} from '../constants/statuses';
import { isoDay, nonNegativeCents, positiveCents } from './finance';

const text = (max = 120) => z.string().trim().max(max).nullish();
const units = z.number().int('Quantities are whole stock units').min(1, 'Quantity must be at least 1').max(1_000_000);

// ── Inventory ───────────────────────────────────────────────────────────────

export const inventoryItemSchema = z.object({
  sku: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  category: z.enum(INVENTORY_CATEGORIES),
  unit: z.string().trim().min(1).max(20),
  vendorId: z.string().nullish(),
  purchaseItemId: z.string().nullish(),
  packSize: z.number().int().min(1).max(100_000).default(1),
  reorderPoint: z.number().int().min(0).max(1_000_000),
  parLevel: z.number().int().min(1).max(1_000_000),
  defaultLocationId: z.string().min(1),
  shelfLifeDays: z.number().int().min(1).max(3650).nullish(),
  valuation: z.enum(INVENTORY_VALUATIONS).default('ASSET'),
  isActive: z.boolean().default(true),
  notes: text(500),
}).refine((v) => v.parLevel >= v.reorderPoint, { message: 'Par level must be at or above the reorder point', path: ['parLevel'] });
export type InventoryItemInput = z.infer<typeof inventoryItemSchema>;
export const inventoryItemUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  vendorId: z.string().nullish(),
  reorderPoint: z.number().int().min(0).max(1_000_000).optional(),
  parLevel: z.number().int().min(1).max(1_000_000).optional(),
  defaultLocationId: z.string().optional(),
  shelfLifeDays: z.number().int().min(1).max(3650).nullish(),
  isActive: z.boolean().optional(),
  notes: text(500),
});

export const inventoryItemListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(),
  location: z.string().optional(),
  status: z.enum(['low', 'out', 'ok', 'reorder']).optional(),
});

export const inventoryTxnListQuerySchema = z.object({
  type: z.string().optional(),
  itemId: z.string().optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

const memo = z.string().trim().min(3, 'Add a short note').max(300);
const line = z.object({ itemId: z.string().min(1), locationId: z.string().min(1), quantity: units });

/** One endpoint, discriminated by type. Quantities are always positive; the type decides direction. */
export const inventoryTxnSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('CONSUMPTION'), date: isoDay, memo, lines: z.array(line).min(1).max(100) }),
  z.object({ type: z.literal('DAMAGE'), date: isoDay, memo, lines: z.array(line).min(1).max(100) }),
  z.object({ type: z.literal('EXPIRED'), date: isoDay, memo, lines: z.array(line).min(1).max(100) }),
  z.object({
    type: z.literal('ADJUSTMENT'), date: isoDay, memo,
    lines: z.array(line.extend({ direction: z.enum(['IN', 'OUT']) })).min(1).max(100),
  }),
  z.object({
    type: z.literal('TRANSFER'), date: isoDay, memo,
    lines: z.array(z.object({ itemId: z.string().min(1), fromLocationId: z.string().min(1), toLocationId: z.string().min(1), quantity: units })
      .refine((l) => l.fromLocationId !== l.toLocationId, { message: 'Pick two different locations', path: ['toLocationId'] })).min(1).max(100),
  }),
  z.object({
    type: z.literal('RECEIPT'), date: isoDay, memo,
    /** Manual receipts are paid on the spot; PO deliveries are received in Procurement. */
    /** CARD/CASH post the purchase now; INVOICE receives stock against an approved vendor invoice (already in the books). */
    paidFrom: z.enum(['CARD', 'CASH', 'INVOICE']),
    billId: z.string().nullish(),
    lines: z.array(line.extend({ unitCostCents: positiveCents, expiresOn: isoDay.nullish() })).min(1).max(100),
  }).refine((v) => v.paidFrom !== 'INVOICE' || Boolean(v.billId), { message: 'Choose the vendor invoice', path: ['billId'] }),
]);
export type InventoryTxnInput = z.infer<typeof inventoryTxnSchema>;

export const inventoryCountSchema = z.object({
  date: isoDay,
  memo,
  counts: z.array(z.object({ itemId: z.string().min(1), locationId: z.string().min(1), countedQty: z.number().int().min(0).max(1_000_000) })).min(1).max(200),
});

export const reviewDiscrepancySchema = z.object({ note: z.string().trim().min(3, 'Explain what you found').max(300) });

export const reorderSchema = z.object({
  orderDate: isoDay,
  items: z.array(z.object({ itemId: z.string().min(1), packs: z.number().int().min(1).max(10_000) })).min(1).max(100),
});

export const valuationQuerySchema = z.object({ asOf: isoDay.optional() });

// ── Fixed assets ────────────────────────────────────────────────────────────

const assetBase = {
  name: z.string().trim().min(2).max(120),
  category: z.enum(ASSET_CATEGORIES),
  make: text(60),
  model: text(60),
  serialNumber: text(60),
  location: z.string().trim().min(2).max(60),
  condition: z.enum(ASSET_CONDITIONS),
  warrantyExpiresOn: isoDay.nullish(),
  vendorId: z.string().nullish(),
  notes: text(1000),
};

const depreciationFields = {
  costCents: positiveCents,
  salvageCents: nonNegativeCents.default(0),
  usefulLifeMonths: z.number().int().min(1, 'At least one month').max(480, 'At most 40 years'),
  depreciationStart: isoDay,
};

export const assetCreateSchema = z.object({
  ...assetBase,
  ...depreciationFields,
  purchaseDate: isoDay,
  /** VENDOR_BILL creates a draft bill for approval; CARD/CASH post now; RECORDED adds an asset already in the books. */
  funding: z.enum(['VENDOR_BILL', 'CARD', 'CASH', 'RECORDED']),
  billNumber: text(40),
}).refine((v) => v.salvageCents < v.costCents, { message: 'Salvage value must be below cost', path: ['salvageCents'] })
  .refine((v) => v.funding !== 'VENDOR_BILL' || Boolean(v.vendorId), { message: 'Choose the vendor that invoiced it', path: ['vendorId'] })
  .refine((v) => v.depreciationStart >= v.purchaseDate.slice(0, 7) + '-01', { message: 'Depreciation cannot start before the purchase month', path: ['depreciationStart'] });
export type AssetCreateInput = z.infer<typeof assetCreateSchema>;

export const assetUpdateSchema = z.object({
  ...Object.fromEntries(Object.entries(assetBase).map(([k, v]) => [k, (v as z.ZodTypeAny).optional()])) as { [K in keyof typeof assetBase]: z.ZodOptional<(typeof assetBase)[K]> },
  status: z.enum(ASSET_STATUSES).optional(),
  costCents: positiveCents.optional(),
  salvageCents: nonNegativeCents.optional(),
  usefulLifeMonths: z.number().int().min(1).max(480).optional(),
  depreciationStart: isoDay.optional(),
});

export const assetListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(),
  status: z.string().optional(),
});

export const maintenanceCreateSchema = z.object({
  type: z.enum(MAINTENANCE_TYPES),
  title: z.string().trim().min(3).max(120),
  description: text(1000),
  assetId: z.string().nullish(),
  vendorId: z.string().nullish(),
  priority: z.enum(TASK_PRIORITIES),
  dueDate: isoDay,
  recurrence: text(20),
  requestedById: z.string().nullish(),
  assignedEmployeeId: z.string().nullish(),
  claimRef: text(40),
  /** Mark the asset under repair while this is open. */
  assetDown: z.boolean().default(false),
});

export const maintenanceUpdateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: text(1000),
  vendorId: z.string().nullish(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: isoDay.optional(),
  assignedEmployeeId: z.string().nullish(),
  claimStatus: z.enum(WARRANTY_CLAIM_STATUSES).optional(),
  claimRef: text(40),
});

/** Workflow moves other than resolve (which posts the cost). */
export const MAINTENANCE_ACTIONS = ['assign', 'start', 'waitingParts', 'close', 'reopen', 'cancel'] as const;
export type MaintenanceAction = (typeof MAINTENANCE_ACTIONS)[number];
export const maintenanceTransitionSchema = z.object({
  action: z.enum(MAINTENANCE_ACTIONS),
  /** assign: vendor and/or in-house technician. */
  vendorId: z.string().nullish(),
  assignedEmployeeId: z.string().nullish(),
  /** Employee performing the move (close requires a manager or owner). */
  actorEmployeeId: z.string().nullish(),
  note: text(500),
}).refine((v) => v.action !== 'assign' || v.vendorId || v.assignedEmployeeId, { message: 'Choose a vendor or technician', path: ['vendorId'] })
  .refine((v) => v.action !== 'waitingParts' || (v.note && v.note.length >= 3), { message: 'Note which part is on order', path: ['note'] });

export const maintenanceCompleteSchema = z.object({
  completedOn: isoDay,
  resolution: z.string().trim().min(3, 'Describe what was done').max(1000),
  costMethod: z.enum(MAINTENANCE_COST_METHODS),
  costCents: nonNegativeCents.default(0),
  billNumber: text(40),
  inspectionResult: z.enum(INSPECTION_RESULTS).nullish(),
  claimStatus: z.enum(WARRANTY_CLAIM_STATUSES).nullish(),
  recoveredCents: nonNegativeCents.nullish(),
}).refine((v) => !['VENDOR_BILL', 'CARD'].includes(v.costMethod) || v.costCents > 0, { message: 'Enter the cost', path: ['costCents'] });

export const maintenanceListQuerySchema = z.object({
  type: z.string().optional(),
  status: z.string().optional(),
  assetId: z.string().optional(),
});
