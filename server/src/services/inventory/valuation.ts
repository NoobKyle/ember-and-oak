import { prisma } from '../../database/client';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { depreciationSchedule } from '../accounting/depreciation';
import { inventoryAlerts } from './alerts';
import { allItemSummaries } from './items';
import { reconciliation } from './stock';
import { listTransactions } from './transactions';

const CATEGORY_ORDER = ['COFFEE_TEA', 'DAIRY', 'FOOD', 'PACKAGING', 'BEVERAGE_SUPPLIES', 'CLEANING'];

async function valueByCategory(companyId: string, asOf?: string) {
  const rows = await prisma.inventoryMovement.findMany({
    where: { item: { companyId, valuation: 'ASSET' }, ...(asOf && { date: { lte: fromIsoDay(asOf) } }) },
    select: { valueDeltaCents: true, qtyDelta: true, item: { select: { category: true } } },
  });
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.item.category, (by.get(r.item.category) ?? 0) + r.valueDeltaCents);
  return CATEGORY_ORDER.filter((c) => c !== 'CLEANING').map((category) => ({ category, valueCents: by.get(category) ?? 0 }));
}

export async function inventoryOverview(companyId: string, today: string) {
  const [items, alerts, recon, recent, byCategory, schedule, maintenance] = await Promise.all([
    allItemSummaries(prisma, companyId),
    inventoryAlerts(prisma, companyId, today),
    reconciliation(prisma, companyId),
    listTransactions(companyId, { limit: 8 }),
    valueByCategory(companyId),
    depreciationSchedule(companyId, today.slice(0, 7)),
    prisma.maintenanceTask.findMany({ where: { companyId, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] } }, select: { dueDate: true, priority: true } }),
  ]);
  const active = items.filter((i) => i.isActive);
  const alertCounts = alerts.reduce<Record<string, number>>((acc, a) => ({ ...acc, [a.type]: (acc[a.type] ?? 0) + 1 }), {});
  return {
    businessDate: today,
    inventoryValueCents: active.filter((i) => i.valuation === 'ASSET').reduce((s, i) => s + i.valueCents, 0),
    itemCount: active.length,
    expensedItemCount: active.filter((i) => i.valuation === 'EXPENSED').length,
    needsReorder: active.filter((i) => i.status === 'REORDER' || i.status === 'OUT').length,
    byCategory,
    alertCounts,
    topAlerts: alerts.slice(0, 6),
    reconciliation: recon,
    recent,
    assets: {
      count: schedule.assets.length,
      costCents: schedule.totals.costCents,
      accumulatedCents: schedule.totals.accumulatedCents,
      bookValueCents: schedule.totals.bookValueCents,
      monthlyDepreciationCents: schedule.totals.monthlyCents,
    },
    maintenance: { open: maintenance.length, overdue: maintenance.filter((m) => toIsoDay(m.dueDate) < today).length },
  };
}

/** Valuation report: totals and categories as of a date, the weekly value trend, COGS by month and the purchase/adjustment history. */
export async function inventoryValuation(companyId: string, today: string, asOf = today) {
  const [byCategory, movements, txns, recon] = await Promise.all([
    valueByCategory(companyId, asOf),
    prisma.inventoryMovement.findMany({
      where: { item: { companyId, valuation: 'ASSET' }, date: { lte: fromIsoDay(asOf) } },
      select: { date: true, valueDeltaCents: true, transaction: { select: { type: true } }, item: { select: { category: true } } },
      orderBy: { date: 'asc' },
    }),
    prisma.inventoryTransaction.findMany({
      where: { companyId, date: { lte: fromIsoDay(asOf) }, type: { in: ['RECEIPT', 'OPENING', 'DAMAGE', 'EXPIRED', 'ADJUSTMENT', 'COST_ADJUSTMENT'] } },
      include: { movements: { include: { item: true } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
    asOf === today ? reconciliation(prisma, companyId) : null,
  ]);

  // Weekly series (Sundays), from the opening count.
  const series: Array<{ date: string; valueCents: number }> = [];
  if (movements.length) {
    const first = toIsoDay(movements[0]!.date);
    let running = 0;
    let k = 0;
    const dayOfWeek = fromIsoDay(first).getUTCDay();
    for (let d = addDays(first, dayOfWeek === 0 ? 0 : 7 - dayOfWeek); ; d = addDays(d, 7)) {
      const end = d > asOf ? asOf : d;
      while (k < movements.length && toIsoDay(movements[k]!.date) <= end) running += movements[k++]!.valueDeltaCents;
      series.push({ date: end, valueCents: running });
      if (end === asOf) break;
    }
  }

  const cogsByMonth = new Map<string, Record<string, number>>();
  for (const m of movements) {
    if (m.transaction.type !== 'CONSUMPTION' && !(m.transaction.type === 'COST_ADJUSTMENT' && m.valueDeltaCents < 0)) continue;
    const month = toIsoDay(m.date).slice(0, 7);
    const row = cogsByMonth.get(month) ?? {};
    row[m.item.category] = (row[m.item.category] ?? 0) - m.valueDeltaCents;
    cogsByMonth.set(month, row);
  }
  const shrinkByMonth = new Map<string, number>();
  for (const m of movements) {
    if (!['DAMAGE', 'EXPIRED', 'ADJUSTMENT'].includes(m.transaction.type)) continue;
    const month = toIsoDay(m.date).slice(0, 7);
    shrinkByMonth.set(month, (shrinkByMonth.get(month) ?? 0) - m.valueDeltaCents);
  }

  const pos = await prisma.goodsReceipt.findMany({ where: { id: { in: txns.map((t) => t.goodsReceiptId).filter(Boolean) as string[] } }, include: { po: { include: { vendor: true } } } });
  const poByReceipt = new Map(pos.map((r) => [r.id, r]));
  const describe = (t: (typeof txns)[number]) => ({
    id: t.id, number: t.number, type: t.type, date: toIsoDay(t.date), memo: t.memo, by: t.createdByName,
    items: t.movements.length,
    valueCents: t.movements.filter((m) => m.item.valuation === 'ASSET').reduce((s, m) => s + m.valueDeltaCents, 0),
    quantityLines: t.movements.map((m) => ({ sku: m.item.sku, name: m.item.name, qtyDelta: m.qtyDelta, unit: m.item.unit, valueDeltaCents: m.valueDeltaCents })),
    purchaseOrder: t.goodsReceiptId && poByReceipt.get(t.goodsReceiptId)
      ? { id: poByReceipt.get(t.goodsReceiptId)!.po.id, poNumber: poByReceipt.get(t.goodsReceiptId)!.po.poNumber, vendor: poByReceipt.get(t.goodsReceiptId)!.po.vendor.name }
      : null,
  });

  return {
    asOf,
    method: 'WEIGHTED_AVERAGE',
    totalCents: byCategory.reduce((s, c) => s + c.valueCents, 0),
    byCategory,
    series,
    cogsByMonth: [...cogsByMonth.entries()].map(([month, cats]) => ({ month, totalCents: Object.values(cats).reduce((s, v) => s + v, 0), byCategory: cats, shrinkCents: shrinkByMonth.get(month) ?? 0 })),
    purchases: txns.filter((t) => t.type === 'RECEIPT' || t.type === 'OPENING').map(describe),
    adjustments: txns.filter((t) => !['RECEIPT', 'OPENING'].includes(t.type)).map(describe),
    reconciliation: recon,
  };
}
