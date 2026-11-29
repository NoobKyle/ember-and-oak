import type { Prisma } from '@prisma/client';
import { formatTxnNumber, stockFromReceipt } from '../../services/inventory/stock';
import { depreciationHistory } from './assets';
import { AS_OF } from './constants';
import { addDays, monthKey, toDate } from './dates';
import type { IdMaps } from './index';
import { INVENTORY_ITEMS, LOCATIONS } from './inventoryItems';
import { maintenanceSeeds } from './operations';
import type { BillRecord } from './simulate/bills';
import { COGS_ACCOUNTS } from './simulate/expenses';
import type { SimulationResult } from './simulate';

type Tx = Prisma.TransactionClient;
type SeededBill = BillRecord & { id: string };

/**
 * Inventory subledger, asset depreciation detail and maintenance links. Runs after procurement
 * so PO receipts and invoice lines exist to link to.
 */
export async function insertInventory(tx: Tx, companyId: string, ids: IdMaps, sim: SimulationResult, bills: SeededBill[]) {
  const ctx = { companyId, userId: ids.users.owner, businessDate: AS_OF };
  const account = (code: string) => ids.accounts.get(code)!;

  // Locations
  const locations = new Map<string, string>();
  for (const [position, l] of LOCATIONS.entries()) {
    locations.set(l.code, (await tx.storageLocation.create({ data: { companyId, ...l, position } })).id);
  }

  // Expensed supplies get a catalog on the janitorial vendor so they can be reordered on a PO.
  for (const it of INVENTORY_ITEMS.filter((i) => i.expensed)) {
    await tx.purchaseItem.create({
      data: { companyId, vendorId: ids.vendors.get(it.vendor)!, sku: it.sku, name: it.name, unit: it.expensed!.purchaseUnit, unitPriceCents: it.expensed!.unitPriceCents, accountId: account('6410') },
    });
  }
  const catalog = new Map((await tx.purchaseItem.findMany({ where: { companyId }, include: { vendor: true } })).map((p) => [`${p.vendorId}:${p.sku}`, p.id]));

  const items = new Map<string, string>();
  for (const it of INVENTORY_ITEMS) {
    const vendorId = ids.vendors.get(it.vendor)!;
    const created = await tx.inventoryItem.create({
      data: {
        companyId, sku: it.sku, name: it.name, category: it.category, unit: it.unit, vendorId, purchaseItemId: catalog.get(`${vendorId}:${it.sku}`) ?? null,
        packSize: it.packSize, reorderPoint: it.reorderPoint, parLevel: it.parLevel, defaultLocationId: locations.get(it.location)!,
        shelfLifeDays: it.shelfLifeDays ?? null, valuation: it.expensed ? 'EXPENSED' : 'ASSET',
        cogsAccountId: account(it.cogs ? COGS_ACCOUNTS[it.cogs] : '6410'),
      },
    });
    items.set(it.sku, created.id);
  }

  // Links from simulated receipts to the PO receipts and invoice lines created in insertProcurement.
  const billByNumber = new Map(bills.map((b) => [b.billNumber, b]));
  const billIds = bills.filter((b) => b.lines).map((b) => b.id);
  const linked = await tx.vendorBill.findMany({
    where: { id: { in: billIds } },
    include: { lines: { orderBy: { position: 'asc' } }, purchaseOrder: { include: { receipts: { include: { lines: { include: { poLine: true } } } } } } },
  });
  const linkedById = new Map(linked.map((b) => [b.id, b]));
  const receiptFor = (billNumber: string) => {
    const b = linkedById.get(billByNumber.get(billNumber)!.id)!;
    return b.purchaseOrder!.receipts[0]!;
  };

  let n = 1001;
  for (const t of sim.inventory) {
    const bill = t.billNumber ? billByNumber.get(t.billNumber) : undefined;
    const receipt = t.type === 'RECEIPT' && bill?.lines ? receiptFor(t.billNumber!) : null;
    const billLines = bill && linkedById.get(bill.id)?.lines;
    await tx.inventoryTransaction.create({
      data: {
        companyId, number: formatTxnNumber(n++), type: t.type, date: toDate(t.date), memo: t.memo, createdByName: t.by,
        journalEntryId: t.entryId, goodsReceiptId: receipt?.id ?? null, billId: bill?.id ?? null,
        movements: {
          create: t.movements.map((m, seq) => ({
            itemId: items.get(m.sku)!, locationId: locations.get(m.location)!, date: toDate(t.date), qtyDelta: m.qtyDelta, valueDeltaCents: m.valueDeltaCents,
            unitCostCents: m.unitCostCents, expiresOn: m.expiresOn ? toDate(m.expiresOn) : null, expectedQty: m.expectedQty ?? null, countedQty: m.countedQty ?? null,
            reason: m.reason ?? null, reviewedAt: m.reviewed ? toDate(m.reviewed.on) : null, reviewedNote: m.reviewed?.note ?? null, seq,
            goodsReceiptLineId: receipt && m.poLineIndex !== undefined ? receipt.lines.find((l) => l.poLine.position === m.poLineIndex)?.id ?? null : null,
            billLineId: billLines && m.billLineIndex !== undefined ? billLines[m.billLineIndex]?.id ?? null : null,
          })),
        },
      },
    });
  }

  // PO receipts the simulation didn't cover (this week's deliveries): received through the app's own path.
  const covered = new Set((await tx.inventoryTransaction.findMany({ where: { companyId, goodsReceiptId: { not: null } }, select: { goodsReceiptId: true } })).map((t) => t.goodsReceiptId));
  const pending = await tx.goodsReceipt.findMany({ where: { companyId }, include: { receivedBy: true }, orderBy: { receivedOn: 'asc' } });
  for (const r of pending.filter((x) => !covered.has(x.id))) {
    await stockFromReceipt(tx, ctx, r.id, r.receivedBy ? `${r.receivedBy.firstName} ${r.receivedBy.lastName}` : null);
  }

  // Fixed assets: per-asset rows behind each month's depreciation entry, and the bill that bought each lot.
  const depEntries = new Map((await tx.journalEntry.findMany({ where: { companyId, source: 'DEPRECIATION' } })).map((e) => [e.reference, e.id]));
  const lastClosed = [...depEntries.keys()].filter(Boolean).sort().at(-1)?.slice(4) ?? monthKey(AS_OF);
  const rows: Prisma.AssetDepreciationCreateManyInput[] = [];
  for (const [tag, history] of depreciationHistory(lastClosed)) {
    for (const h of history) {
      const entry = depEntries.get(`DEP-${h.month}`);
      if (entry) rows.push({ assetId: ids.assets.get(tag)!, month: h.month, amountCents: h.amountCents, journalEntryId: entry });
    }
  }
  await tx.assetDepreciation.createMany({ data: rows });
  for (const b of bills.filter((x) => x.description.startsWith('Equipment purchase'))) {
    const tags = b.description.split(':')[1]?.split(',').map((t) => t.trim()) ?? [];
    for (const tag of tags) if (ids.assets.has(tag)) await tx.asset.update({ where: { id: ids.assets.get(tag)! }, data: { billId: b.id } });
  }

  // Completed maintenance links to the service provider's bill for the same work.
  const tasks = await tx.maintenanceTask.findMany({ where: { companyId, costMethod: 'VENDOR_BILL' } });
  for (const task of tasks) {
    const seed = maintenanceSeeds.find((m) => m.title === task.title && m.completedOn && toDate(m.completedOn).getTime() === task.completedOn?.getTime());
    if (!seed?.completedOn || !seed.vendor) continue;
    const bill = bills.find((b) => b.vendorKey === seed.vendor && b.amountCents === seed.costCents && b.issueDate >= addDays(seed.completedOn!, -3) && b.issueDate <= addDays(seed.completedOn!, 3));
    if (bill) await tx.maintenanceTask.update({ where: { id: task.id }, data: { billId: bill.id } });
  }
}
