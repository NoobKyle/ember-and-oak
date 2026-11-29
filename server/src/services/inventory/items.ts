import type { InventoryItemInput } from '@ember/shared';
import { z } from 'zod';
import { inventoryItemUpdateSchema } from '@ember/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { averageCost, stockStatus, type StockStatus } from './costing';
import { itemBalances } from './stock';

const OPEN_PO = ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'];
const COGS_BY_CATEGORY: Record<string, string> = { COFFEE_TEA: '5000', DAIRY: '5010', FOOD: '5020', PACKAGING: '5030', BEVERAGE_SUPPLIES: '5040', CLEANING: '6410' };

type ItemRow = Prisma.InventoryItemGetPayload<{ include: { vendor: true; defaultLocation: true; purchaseItem: true } }>;

/** Stock units still due on approved/ordered POs, by inventory item. */
export async function onOrderByItem(db: Db, companyId: string) {
  const lines = await db.purchaseOrderLine.findMany({
    where: { po: { companyId, status: { in: OPEN_PO } }, item: { inventoryItem: { isNot: null } } },
    include: { item: { include: { inventoryItem: true } }, po: true },
  });
  const out = new Map<string, { units: number; orders: Array<{ poId: string; poNumber: string; expectedDate: string; units: number }> }>();
  for (const l of lines) {
    const inv = l.item!.inventoryItem!;
    const units = Math.max(0, l.quantity - l.receivedQty) * inv.packSize;
    if (!units) continue;
    const row = out.get(inv.id) ?? { units: 0, orders: [] };
    row.units += units;
    row.orders.push({ poId: l.poId, poNumber: l.po.poNumber, expectedDate: toIsoDay(l.po.expectedDate), units });
    out.set(inv.id, row);
  }
  return out;
}

async function lastReceipts(db: Db, companyId: string) {
  const rows = await db.inventoryMovement.groupBy({ by: ['itemId'], where: { item: { companyId }, qtyDelta: { gt: 0 }, transaction: { type: 'RECEIPT' } }, _max: { date: true } });
  return new Map(rows.map((r) => [r.itemId, r._max.date ? toIsoDay(r._max.date) : null]));
}

/** Catalog price per stock unit (the cost basis for expensed supplies and empty shelves). */
export const catalogUnitCents = (item: ItemRow) => (item.purchaseItem ? item.purchaseItem.unitPriceCents / Math.max(1, item.packSize) : 0);

export function summarize(item: ItemRow, bal: { qty: number; valueCents: number; byLocation: Map<string, number> } | undefined, onOrder: number, lastPurchase: string | null) {
  const qty = bal?.qty ?? 0;
  const value = item.valuation === 'ASSET' ? bal?.valueCents ?? 0 : 0;
  const avg = item.valuation === 'ASSET' && qty > 0 ? averageCost({ qty, valueCents: value }) : catalogUnitCents(item);
  const status: StockStatus = item.isActive ? stockStatus(item, qty, onOrder) : 'OK';
  return {
    id: item.id,
    sku: item.sku,
    name: item.name,
    category: item.category,
    unit: item.unit,
    packSize: item.packSize,
    purchaseUnit: item.purchaseItem?.unit ?? item.unit,
    vendor: item.vendor ? { id: item.vendor.id, name: item.vendor.name } : null,
    location: { id: item.defaultLocation.id, name: item.defaultLocation.name },
    valuation: item.valuation,
    onHand: qty,
    onOrder,
    reorderPoint: item.reorderPoint,
    parLevel: item.parLevel,
    unitCostCents: Math.round(avg * 100) / 100,
    valueCents: value,
    lastPurchaseDate: lastPurchase,
    shelfLifeDays: item.shelfLifeDays,
    isActive: item.isActive,
    status,
  };
}
export type ItemSummary = ReturnType<typeof summarize>;

export async function allItemSummaries(db: Db, companyId: string) {
  const [items, balances, onOrder, last] = await Promise.all([
    db.inventoryItem.findMany({ where: { companyId }, include: { vendor: true, defaultLocation: true, purchaseItem: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
    itemBalances(db, companyId),
    onOrderByItem(db, companyId),
    lastReceipts(db, companyId),
  ]);
  return items.map((i) => ({ ...summarize(i, balances.get(i.id), onOrder.get(i.id)?.units ?? 0, last.get(i.id) ?? null), byLocation: balances.get(i.id)?.byLocation ?? new Map<string, number>() }));
}

export async function listItems(companyId: string, filter: { q?: string; category?: string; location?: string; status?: string }) {
  const rows = await allItemSummaries(prisma, companyId);
  const q = filter.q?.toLowerCase();
  return rows
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q) || r.vendor?.name.toLowerCase().includes(q))
    .filter((r) => !filter.category || r.category === filter.category)
    .filter((r) => !filter.location || (r.byLocation.get(filter.location) ?? 0) > 0 || r.location.id === filter.location)
    .filter((r) => !filter.status
      || (filter.status === 'out' && r.status === 'OUT')
      || (filter.status === 'reorder' && (r.status === 'REORDER' || r.status === 'OUT'))
      || (filter.status === 'low' && r.status !== 'OK')
      || (filter.status === 'ok' && r.status === 'OK'))
    .map(({ byLocation: _b, ...r }) => r);
}

export async function listLocations(companyId: string) {
  const [locations, balances, items] = await Promise.all([
    prisma.storageLocation.findMany({ where: { companyId }, orderBy: { position: 'asc' } }),
    itemBalances(prisma, companyId),
    prisma.inventoryItem.findMany({ where: { companyId }, select: { id: true } }),
  ]);
  return locations.map((l) => ({
    id: l.id, code: l.code, name: l.name, type: l.type,
    itemCount: items.filter((i) => (balances.get(i.id)?.byLocation.get(l.id) ?? 0) > 0).length,
  }));
}

export async function getItem(companyId: string, id: string) {
  const item = await prisma.inventoryItem.findFirst({ where: { id, companyId }, include: { vendor: true, defaultLocation: true, purchaseItem: true } });
  if (!item) throw AppError.notFound('Inventory item not found');
  const [balances, onOrder, last, locations, movements, cogs] = await Promise.all([
    itemBalances(prisma, companyId, [id]),
    onOrderByItem(prisma, companyId),
    lastReceipts(prisma, companyId),
    prisma.storageLocation.findMany({ where: { companyId }, orderBy: { position: 'asc' } }),
    prisma.inventoryMovement.findMany({
      where: { itemId: id }, include: { transaction: true, location: true },
      orderBy: [{ date: 'desc' }, { transaction: { createdAt: 'desc' } }, { seq: 'desc' }],
    }),
    item.cogsAccountId ? prisma.ledgerAccount.findUnique({ where: { id: item.cogsAccountId } }) : null,
  ]);
  const bal = balances.get(id);
  const entryIds = [...new Set(movements.map((m) => m.transaction.journalEntryId).filter(Boolean) as string[])];
  const entries = new Map((await prisma.journalEntry.findMany({ where: { id: { in: entryIds } }, select: { id: true, entryNumber: true } })).map((e) => [e.id, e.entryNumber]));
  // Running balance, newest first: walk back from the current totals.
  let qty = bal?.qty ?? 0;
  let value = bal?.valueCents ?? 0;
  const history = movements.map((m) => {
    const row = {
      id: m.id, date: toIsoDay(m.date), type: m.transaction.type, number: m.transaction.number, transactionId: m.transactionId,
      memo: m.transaction.memo, reason: m.reason, location: m.location.name, qtyDelta: m.qtyDelta, valueDeltaCents: m.valueDeltaCents,
      unitCostCents: m.unitCostCents, qtyAfter: qty, valueAfterCents: value, expiresOn: m.expiresOn ? toIsoDay(m.expiresOn) : null,
      expectedQty: m.expectedQty, countedQty: m.countedQty, reviewedAt: m.reviewedAt ? toIsoDay(m.reviewedAt) : null, reviewedNote: m.reviewedNote,
      entry: m.transaction.journalEntryId ? { id: m.transaction.journalEntryId, entryNumber: entries.get(m.transaction.journalEntryId) ?? 0 } : null,
      by: m.transaction.createdByName,
    };
    qty -= m.qtyDelta;
    value -= m.valueDeltaCents;
    return row;
  });
  const purchases = history.filter((h) => h.type === 'RECEIPT' || h.type === 'OPENING');
  return {
    ...summarize(item, bal, onOrder.get(id)?.units ?? 0, last.get(id) ?? null),
    notes: item.notes,
    defaultLocationId: item.defaultLocationId,
    vendorId: item.vendorId,
    purchaseItem: item.purchaseItem ? { id: item.purchaseItem.id, sku: item.purchaseItem.sku, unit: item.purchaseItem.unit, unitPriceCents: item.purchaseItem.unitPriceCents } : null,
    cogsAccount: cogs ? { id: cogs.id, code: cogs.code, name: cogs.name } : null,
    balances: locations.map((l) => ({ locationId: l.id, name: l.name, qty: bal?.byLocation.get(l.id) ?? 0 })).filter((b) => b.qty !== 0 || b.locationId === item.defaultLocationId),
    openOrders: onOrder.get(id)?.orders ?? [],
    history,
    purchases,
  };
}

export async function createItem(ctx: AccountingContext, input: InventoryItemInput) {
  return prisma.$transaction(async (tx) => {
    if (await tx.inventoryItem.findFirst({ where: { companyId: ctx.companyId, sku: input.sku } })) throw conflict(`SKU ${input.sku} already exists`);
    if (input.purchaseItemId) {
      const pi = await tx.purchaseItem.findFirst({ where: { id: input.purchaseItemId, companyId: ctx.companyId } });
      if (!pi) throw AppError.badRequest('Catalog item not found');
      if (await tx.inventoryItem.findFirst({ where: { purchaseItemId: pi.id } })) throw conflict('That catalog item is already linked to a stock item');
    }
    const location = await tx.storageLocation.findFirst({ where: { id: input.defaultLocationId, companyId: ctx.companyId } });
    if (!location) throw AppError.badRequest('Storage location not found');
    const cogs = await tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: input.valuation === 'EXPENSED' ? '6410' : COGS_BY_CATEGORY[input.category] ?? '5000' } });
    const item = await tx.inventoryItem.create({
      data: {
        companyId: ctx.companyId, sku: input.sku, name: input.name, category: input.category, unit: input.unit, vendorId: input.vendorId ?? null,
        purchaseItemId: input.purchaseItemId ?? null, packSize: input.packSize, reorderPoint: input.reorderPoint, parLevel: input.parLevel,
        defaultLocationId: location.id, shelfLifeDays: input.shelfLifeDays ?? null, valuation: input.valuation, cogsAccountId: cogs.id,
        isActive: input.isActive, notes: input.notes ?? null,
      },
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'InventoryItem', entityId: item.id, summary: `Added stock item ${item.sku} ${item.name}` });
    return item;
  });
}

export async function updateItem(ctx: AccountingContext, id: string, input: z.infer<typeof inventoryItemUpdateSchema>) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!item) throw AppError.notFound('Inventory item not found');
    const reorderPoint = input.reorderPoint ?? item.reorderPoint;
    const parLevel = input.parLevel ?? item.parLevel;
    if (parLevel < reorderPoint) throw AppError.badRequest('Par level must be at or above the reorder point');
    const updated = await tx.inventoryItem.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }), ...(input.vendorId !== undefined && { vendorId: input.vendorId }),
        reorderPoint, parLevel, ...(input.defaultLocationId && { defaultLocationId: input.defaultLocationId }),
        ...(input.shelfLifeDays !== undefined && { shelfLifeDays: input.shelfLifeDays }), ...(input.isActive !== undefined && { isActive: input.isActive }),
        ...(input.notes !== undefined && { notes: input.notes }),
      },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'InventoryItem', entityId: id, summary: `Updated ${item.sku}`, changes: input });
    return updated;
  });
}
