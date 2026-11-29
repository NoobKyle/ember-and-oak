import type { InventoryAlertType } from '@ember/shared';
import { reorderSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { AppError } from '../../utils/AppError';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { createOrder } from '../procurement/orders';
import { checkUsage, expiredLayers, remainingLayers, suggestedPacks } from './costing';
import { allItemSummaries, type ItemSummary } from './items';

export interface InventoryAlert {
  id: string;
  type: InventoryAlertType;
  severity: 'high' | 'medium' | 'low';
  item: Pick<ItemSummary, 'id' | 'sku' | 'name' | 'unit' | 'category' | 'vendor' | 'onHand' | 'onOrder' | 'reorderPoint' | 'parLevel' | 'packSize' | 'purchaseUnit' | 'valuation'>;
  title: string;
  detail: string;
  valueCents: number | null;
  suggestedPacks: number | null;
  /** Count adjustment to review (discrepancies). */
  movementId: string | null;
  date: string | null;
}

const DISCREPANCY_CENTS = 25_00;
const DISCREPANCY_PCT = 0.05;

const pick = (i: ItemSummary): InventoryAlert['item'] => ({
  id: i.id, sku: i.sku, name: i.name, unit: i.unit, category: i.category, vendor: i.vendor, onHand: i.onHand, onOrder: i.onOrder,
  reorderPoint: i.reorderPoint, parLevel: i.parLevel, packSize: i.packSize, purchaseUnit: i.purchaseUnit, valuation: i.valuation,
});
const plural = (n: number, unit: string) => `${n.toLocaleString('en-US')} ${unit}${n === 1 || ['each', 'lb'].includes(unit) ? '' : 's'}`;

/** All open inventory alerts, computed from balances and movements (nothing is stored). */
export async function inventoryAlerts(db: Db, companyId: string, today: string): Promise<InventoryAlert[]> {
  const items = (await allItemSummaries(db, companyId)).filter((i) => i.isActive);
  const alerts: InventoryAlert[] = [];

  // Stock levels
  for (const i of items) {
    if (i.status === 'OK') continue;
    const packs = suggestedPacks(i, i.onHand, i.onOrder);
    if (i.status === 'LOW') {
      alerts.push({
        id: `low:${i.id}`, type: 'LOW_STOCK', severity: 'low', item: pick(i), date: null, movementId: null, valueCents: null, suggestedPacks: null,
        title: `${i.name} is low`, detail: `${plural(i.onHand, i.unit)} on hand (reorder point ${i.reorderPoint}); ${plural(i.onOrder, i.unit)} already on order.`,
      });
    } else {
      alerts.push({
        id: `reorder:${i.id}`, type: 'REORDER', severity: i.status === 'OUT' || i.valuation === 'ASSET' ? 'high' : 'medium', item: pick(i), date: null, movementId: null,
        valueCents: i.vendor ? packs * Math.round(i.unitCostCents * i.packSize) : null, suggestedPacks: packs,
        title: i.status === 'OUT' ? `Out of ${i.name}` : `Reorder ${i.name}`,
        detail: `${plural(i.onHand, i.unit)} on hand${i.onOrder ? ` + ${plural(i.onOrder, i.unit)} on order` : ', nothing on order'}; reorder point ${i.reorderPoint}. Suggest ${plural(packs, i.purchaseUnit)} to reach par ${i.parLevel}.`,
      });
    }
  }

  const ids = items.map((i) => i.id);
  const movements = await db.inventoryMovement.findMany({
    where: { itemId: { in: ids } }, include: { transaction: true },
    orderBy: [{ date: 'asc' }, { transaction: { createdAt: 'asc' } }, { seq: 'asc' }],
  });
  const byItem = new Map<string, typeof movements>();
  for (const m of movements) byItem.set(m.itemId, [...(byItem.get(m.itemId) ?? []), m]);

  // Expired stock still on the shelf (oldest-first usage)
  for (const i of items.filter((x) => x.shelfLifeDays)) {
    const layers = remainingLayers((byItem.get(i.id) ?? []).filter((m) => m.transaction.type !== 'TRANSFER').map((m) => ({ date: toIsoDay(m.date), qtyDelta: m.qtyDelta, expiresOn: m.expiresOn ? toIsoDay(m.expiresOn) : null })));
    const expired = expiredLayers(layers, today);
    if (!expired.length) continue;
    const qty = expired.reduce((s, l) => s + l.qty, 0);
    alerts.push({
      id: `expired:${i.id}`, type: 'EXPIRED', severity: 'high', item: pick(i), date: expired[0]!.expiresOn, movementId: null,
      valueCents: i.valuation === 'ASSET' ? Math.round(qty * i.unitCostCents) : null, suggestedPacks: null,
      title: `${plural(qty, i.unit)} of ${i.name} past date`,
      detail: `Received ${expired[0]!.receivedOn}, expired ${expired[0]!.expiresOn}. Pull it and record an expired write-off.`,
    });
  }

  // Unusual usage: the latest weekly count vs the eight before it
  const lastCount = movements.filter((m) => m.transaction.type === 'CONSUMPTION').map((m) => toIsoDay(m.date)).sort().at(-1);
  if (lastCount) {
    const weekOf = (day: string) => Math.floor((fromIsoDay(lastCount).getTime() - fromIsoDay(day).getTime()) / (7 * 86_400_000));
    for (const i of items) {
      const weeks = new Array<number>(9).fill(0);
      for (const m of byItem.get(i.id) ?? []) {
        if (m.transaction.type !== 'CONSUMPTION') continue;
        const w = weekOf(toIsoDay(m.date));
        if (w >= 0 && w < 9) weeks[w]! += -m.qtyDelta;
      }
      const prior = weeks.slice(1).filter((w) => w > 0);
      const check = checkUsage(weeks[0]!, prior, i.unitCostCents);
      if (!check.flagged) continue;
      alerts.push({
        id: `usage:${i.id}`, type: 'UNUSUAL_CONSUMPTION', severity: 'low', item: pick(i), date: lastCount, movementId: null,
        valueCents: check.varianceCents, suggestedPacks: null,
        title: `${i.name} usage ${check.ratio! > 1 ? 'up' : 'down'} ${Math.round(Math.abs(check.ratio! - 1) * 100)}%`,
        detail: `${plural(weeks[0]!, i.unit)} used in the week to ${lastCount} vs a ${Math.round(check.baselineUnits).toLocaleString('en-US')} weekly average. Check for waste, unlogged catering use or a recording error.`,
      });
    }
  }

  // Count discrepancies not yet reviewed
  for (const m of movements.filter((x) => x.expectedQty !== null && !x.reviewedAt)) {
    const i = items.find((x) => x.id === m.itemId)!;
    const diff = (m.countedQty ?? 0) - (m.expectedQty ?? 0);
    const pct = m.expectedQty ? Math.abs(diff) / m.expectedQty : 1;
    if (Math.abs(m.valueDeltaCents) < DISCREPANCY_CENTS && pct < DISCREPANCY_PCT) continue;
    alerts.push({
      id: `count:${m.id}`, type: 'DISCREPANCY', severity: 'medium', item: pick(i), date: toIsoDay(m.date), movementId: m.id,
      valueCents: m.valueDeltaCents, suggestedPacks: null,
      title: `Count ${diff < 0 ? 'short' : 'over'}: ${plural(Math.abs(diff), i.unit)} of ${i.name}`,
      detail: `Counted ${m.countedQty} vs ${m.expectedQty} expected on ${toIsoDay(m.date)} (${m.transaction.number}). Review and note the cause.`,
    });
  }

  const rank = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.type.localeCompare(b.type) || a.item.name.localeCompare(b.item.name));
}

/** Low-stock alerts → draft purchase orders, one per preferred supplier, at catalog prices. */
export async function reorder(ctx: AccountingContext, input: z.infer<typeof reorderSchema>) {
  if (input.orderDate > ctx.businessDate) throw AppError.badRequest('Order date cannot be in the future');
  const items = await prisma.inventoryItem.findMany({ where: { companyId: ctx.companyId, id: { in: input.items.map((i) => i.itemId) } }, include: { purchaseItem: true, vendor: true } });
  if (items.length !== input.items.length) throw AppError.badRequest('Unknown inventory item');
  for (const i of items) if (!i.purchaseItem || !i.vendorId) throw conflict(`${i.name} has no supplier catalog item to order from`);
  const byVendor = new Map<string, typeof items>();
  for (const i of items) byVendor.set(i.vendorId!, [...(byVendor.get(i.vendorId!) ?? []), i]);
  return prisma.$transaction(async (tx) => {
    const orders = [];
    for (const [vendorId, list] of byVendor) {
      const lastPo = await tx.purchaseOrder.findFirst({ where: { vendorId, status: 'RECEIVED' }, include: { receipts: true }, orderBy: { orderDate: 'desc' } });
      const lead = lastPo?.receipts[0] ? Math.max(1, Math.round((lastPo.receipts[0].receivedOn.getTime() - lastPo.orderDate.getTime()) / 86_400_000)) : 7;
      const po = await createOrder(ctx, {
        vendorId, orderDate: input.orderDate, expectedDate: addDays(input.orderDate, lead),
        notes: `Created from inventory reorder alerts (${list.map((i) => i.sku).join(', ')}).`,
        lines: list.map((i) => ({
          itemId: i.purchaseItem!.id, description: i.purchaseItem!.name, unit: i.purchaseItem!.unit,
          quantity: input.items.find((x) => x.itemId === i.id)!.packs, unitPriceCents: i.purchaseItem!.unitPriceCents,
        })),
      }, { db: tx });
      orders.push({ id: po.id, poNumber: po.poNumber, vendor: list[0]!.vendor!.name, totalCents: po.totalCents, lines: list.length });
    }
    await audit(tx, ctx, { action: 'CREATE', entityType: 'PurchaseOrder', entityId: orders[0]!.id, summary: `Created ${orders.length} draft PO(s) from reorder alerts` });
    return { orders };
  });
}
