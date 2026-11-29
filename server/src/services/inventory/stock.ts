import type { InventoryTxnType } from '@ember/shared';
import type { InventoryItem } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { postEntry, type LineInput } from '../accounting/posting';
import { allocate, gainValue, issueCost, type StockState } from './costing';

export const SHRINK_CODE = '5050';
export const INVENTORY_CODE = '1200';

export const formatTxnNumber = (n: number) => `IT-${n}`;

export async function nextTxnNumber(db: Db, companyId: string) {
  // Transactions are never deleted, so the count gives the next number.
  return formatTxnNumber(1001 + (await db.inventoryTransaction.count({ where: { companyId } })));
}

export interface ItemBalance extends StockState {
  byLocation: Map<string, number>;
  lastDate: string | null;
}

/** Balances are always summed from movements: quantity per location, value per item. */
export async function itemBalances(db: Db, companyId: string, itemIds?: string[], asOf?: string): Promise<Map<string, ItemBalance>> {
  const where = { item: { companyId }, ...(itemIds && { itemId: { in: itemIds } }), ...(asOf && { date: { lte: fromIsoDay(asOf) } }) };
  const [byLoc, last] = await Promise.all([
    db.inventoryMovement.groupBy({ by: ['itemId', 'locationId'], where, _sum: { qtyDelta: true, valueDeltaCents: true } }),
    db.inventoryMovement.groupBy({ by: ['itemId'], where, _max: { date: true } }),
  ]);
  const out = new Map<string, ItemBalance>();
  for (const r of byLoc) {
    const b = out.get(r.itemId) ?? { qty: 0, valueCents: 0, byLocation: new Map(), lastDate: null };
    b.qty += r._sum.qtyDelta ?? 0;
    b.valueCents += r._sum.valueDeltaCents ?? 0;
    b.byLocation.set(r.locationId, (b.byLocation.get(r.locationId) ?? 0) + (r._sum.qtyDelta ?? 0));
    out.set(r.itemId, b);
  }
  for (const r of last) {
    const b = out.get(r.itemId);
    if (b && r._max.date) b.lastDate = toIsoDay(r._max.date);
  }
  return out;
}

export interface MovementInput {
  itemId: string;
  locationId: string;
  qtyDelta: number;
  /** Inbound value (receipts) or value-only change; omitted for outbound (weighted average) and count gains. */
  valueDeltaCents?: number;
  /** Account that takes the other side of this line's value (COGS, shrinkage, cash…); null = no journal entry. */
  offsetAccountId?: string | null;
  expiresOn?: string | null;
  expectedQty?: number | null;
  countedQty?: number | null;
  reason?: string | null;
  goodsReceiptLineId?: string | null;
  billLineId?: string | null;
}

export interface TransactionInput {
  type: InventoryTxnType;
  date: string;
  memo: string;
  goodsReceiptId?: string | null;
  billId?: string | null;
  createdByName?: string | null;
  lines: MovementInput[];
  /** Extra journal lines (e.g. an expensed supply purchase) posted with this transaction. */
  extraJournal?: LineInput[];
  reference?: string;
}

/** Fallback unit cost for a gain on an empty shelf: the catalog price per stock unit. */
async function fallbackUnitCents(db: Db, item: InventoryItem) {
  if (!item.purchaseItemId) return 0;
  const pi = await db.purchaseItem.findUnique({ where: { id: item.purchaseItemId } });
  return pi ? pi.unitPriceCents / Math.max(1, item.packSize) : 0;
}

/**
 * The one way stock changes. Validates dates and on-hand quantities, values outbound lines at
 * weighted average, writes the movements and posts the journal entry for capitalized items.
 */
export async function recordTransaction(db: Db, ctx: AccountingContext, input: TransactionInput) {
  if (input.date > ctx.businessDate) throw AppError.badRequest('Inventory transactions cannot be dated in the future');
  const itemIds = [...new Set(input.lines.map((l) => l.itemId))];
  const items = new Map((await db.inventoryItem.findMany({ where: { id: { in: itemIds }, companyId: ctx.companyId } })).map((i) => [i.id, i]));
  if (items.size !== itemIds.length) throw AppError.badRequest('Unknown inventory item');
  const locationIds = [...new Set(input.lines.map((l) => l.locationId))];
  const locations = await db.storageLocation.count({ where: { id: { in: locationIds }, companyId: ctx.companyId } });
  if (locations !== locationIds.length) throw AppError.badRequest('Unknown storage location');

  const balances = await itemBalances(db, ctx.companyId, itemIds);
  const running = new Map(itemIds.map((id) => {
    const b = balances.get(id);
    return [id, { qty: b?.qty ?? 0, valueCents: b?.valueCents ?? 0, byLocation: new Map(b?.byLocation ?? []), lastDate: b?.lastDate ?? null }];
  }));

  const movements: Array<MovementInput & { valueDeltaCents: number; unitCostCents: number }> = [];
  for (const line of input.lines) {
    const item = items.get(line.itemId)!;
    const s = running.get(line.itemId)!;
    if (s.lastDate && input.date < s.lastDate) {
      throw conflict(`${item.name} already has stock activity on ${s.lastDate}. Record transactions in date order (on or after ${s.lastDate}).`);
    }
    // Transfers move units between locations; the item's value doesn't change.
    const valued = item.valuation === 'ASSET' && input.type !== 'TRANSFER';
    let value = 0;
    if (line.qtyDelta < 0) {
      const out = -line.qtyDelta;
      const atLoc = s.byLocation.get(line.locationId) ?? 0;
      if (out > atLoc) throw conflict(`${item.name}: only ${atLoc} ${item.unit} at that location (${s.qty} in total); cannot remove ${out}`);
      value = valued ? -issueCost(s, out) : 0;
    } else if (line.qtyDelta > 0) {
      value = !valued ? 0 : line.valueDeltaCents ?? gainValue(s, line.qtyDelta, await fallbackUnitCents(db, item));
    } else {
      value = valued ? line.valueDeltaCents ?? 0 : 0;
      if (s.valueCents + value < 0) throw conflict(`${item.name}: adjustment would make the stock value negative`);
    }
    s.qty += line.qtyDelta;
    s.valueCents += value;
    s.byLocation.set(line.locationId, (s.byLocation.get(line.locationId) ?? 0) + line.qtyDelta);
    if (s.qty === 0 && s.valueCents !== 0 && line.qtyDelta < 0) throw new Error('Weighted average left value on an empty shelf');
    movements.push({ ...line, valueDeltaCents: value, unitCostCents: line.qtyDelta ? Math.abs(value / line.qtyDelta) : 0 });
  }

  // Journal entry: each valued line moves 1200 one way and its offset account the other.
  const net = new Map<string, number>();
  const bump = (accountId: string, debit: number) => net.set(accountId, (net.get(accountId) ?? 0) + debit);
  let inventoryAccountId: string | null = null;
  for (const m of movements) {
    if (!m.valueDeltaCents || !m.offsetAccountId) continue;
    inventoryAccountId ??= (await db.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: INVENTORY_CODE } })).id;
    bump(inventoryAccountId, m.valueDeltaCents);
    bump(m.offsetAccountId, -m.valueDeltaCents);
  }
  const journalLines: LineInput[] = [
    ...[...net.entries()].filter(([, v]) => v !== 0).map(([accountId, v]) => ({ accountId, debitCents: Math.max(0, v), creditCents: Math.max(0, -v) })),
    ...(input.extraJournal ?? []),
  ];
  const number = await nextTxnNumber(db, ctx.companyId);
  const entry = journalLines.length
    ? await postEntry(db, ctx, { date: input.date, memo: `Inventory ${input.type.toLowerCase().replace('_', ' ')} – ${input.memo}`, reference: input.reference ?? number, source: 'INVENTORY', lines: journalLines })
    : null;

  const txn = await db.inventoryTransaction.create({
    data: {
      companyId: ctx.companyId, number, type: input.type, date: fromIsoDay(input.date), memo: input.memo,
      createdByName: input.createdByName ?? null, journalEntryId: entry?.id ?? null, goodsReceiptId: input.goodsReceiptId ?? null, billId: input.billId ?? null,
      movements: {
        create: movements.map((m, seq) => ({
          itemId: m.itemId, locationId: m.locationId, date: fromIsoDay(input.date), qtyDelta: m.qtyDelta, valueDeltaCents: m.valueDeltaCents,
          unitCostCents: m.unitCostCents, expiresOn: m.expiresOn ? fromIsoDay(m.expiresOn) : null, expectedQty: m.expectedQty ?? null,
          countedQty: m.countedQty ?? null, reason: m.reason ?? null, goodsReceiptLineId: m.goodsReceiptLineId ?? null, billLineId: m.billLineId ?? null, seq,
        })),
      },
    },
  });
  await audit(db, ctx, { action: 'CREATE', entityType: 'InventoryTransaction', entityId: txn.id, summary: `Recorded ${number} (${input.type.toLowerCase()}): ${input.memo}` });
  return { ...txn, entryId: entry?.id ?? null, entryNumber: entry?.entryNumber ?? null };
}

// ── Procurement hooks ──────────────────────────────────────────────────────

/** A PO goods receipt puts stock on the shelf at the PO price (the GL waits for the invoice). */
export async function stockFromReceipt(db: Db, ctx: AccountingContext, receiptId: string, createdByName?: string | null) {
  const receipt = await db.goodsReceipt.findUniqueOrThrow({
    where: { id: receiptId },
    include: { po: { include: { vendor: true } }, lines: { include: { poLine: { include: { item: { include: { inventoryItem: true } } } } } } },
  });
  const day = toIsoDay(receipt.receivedOn);
  const lines: MovementInput[] = receipt.lines.flatMap((l) => {
    const inv = l.poLine.item?.inventoryItem;
    if (!inv || !l.quantityReceived) return [];
    return [{
      itemId: inv.id, locationId: inv.defaultLocationId, qtyDelta: l.quantityReceived * inv.packSize,
      valueDeltaCents: l.quantityReceived * l.poLine.unitPriceCents, offsetAccountId: null,
      expiresOn: inv.shelfLifeDays ? addDays(day, inv.shelfLifeDays) : null, goodsReceiptLineId: l.id,
    }];
  });
  if (!lines.length) return null;
  return recordTransaction(db, { ...ctx, businessDate: ctx.businessDate < day ? day : ctx.businessDate }, {
    type: 'RECEIPT', date: day, memo: `Received ${receipt.receiptNumber} against ${receipt.po.poNumber} (${receipt.po.vendor.name})`,
    goodsReceiptId: receipt.id, createdByName: createdByName ?? null, lines,
  });
}

/**
 * When a PO invoice is approved, its billed cost replaces the PO cost: price variances and
 * invoice-only charges adjust the item's value. If the stock is already used up, the variance
 * goes straight to that item's cost of goods sold.
 */
export async function costAdjustmentsForBill(db: Db, ctx: AccountingContext, billId: string) {
  const bill = await db.vendorBill.findUniqueOrThrow({
    where: { id: billId },
    include: { lines: { orderBy: { position: 'asc' }, include: { account: true, poLine: { include: { item: { include: { inventoryItem: true } } } } } } },
  });
  if (!bill.purchaseOrderId) return null;
  const goods = bill.lines.filter((l) => l.poLine?.item?.inventoryItem?.valuation === 'ASSET' && l.quantity);
  if (!goods.length) return null;
  const deltas: Array<{ billLineId: string; itemId: string; cents: number; reason: string }> = [];
  for (const l of goods) {
    const diff = l.amountCents - l.quantity! * l.poLine!.unitPriceCents;
    if (diff) deltas.push({ billLineId: l.id, itemId: l.poLine!.item!.inventoryItem!.id, cents: diff, reason: `Billed ${(l.amountCents / 100).toFixed(2)} vs PO ${((l.quantity! * l.poLine!.unitPriceCents) / 100).toFixed(2)}` });
  }
  const extras = bill.lines.filter((l) => !l.poLineId && l.account.code === INVENTORY_CODE);
  for (const x of extras) {
    const split = allocate(x.amountCents, goods.map((g) => g.quantity! * g.poLine!.unitPriceCents));
    goods.forEach((g, k) => {
      if (split[k]) deltas.push({ billLineId: x.id, itemId: g.poLine!.item!.inventoryItem!.id, cents: split[k]!, reason: `${x.description} allocated by value` });
    });
  }
  if (!deltas.length) return null;
  return applyValueDeltas(db, ctx, { billId, memo: `Invoice ${bill.billNumber}: billed cost differs from PO`, deltas });
}

/** Undo the value adjustments of a voided invoice. */
export async function reverseBillAdjustments(db: Db, ctx: AccountingContext, billId: string) {
  const moves = await db.inventoryMovement.findMany({ where: { transaction: { billId, type: 'COST_ADJUSTMENT' } } });
  if (!moves.length) return null;
  const bill = await db.vendorBill.findUniqueOrThrow({ where: { id: billId } });
  return applyValueDeltas(db, ctx, {
    billId, memo: `Void ${bill.billNumber}: reverse cost adjustments`,
    deltas: moves.map((m) => ({ billLineId: m.billLineId ?? '', itemId: m.itemId, cents: -m.valueDeltaCents, reason: 'Invoice voided' })),
  });
}

async function applyValueDeltas(db: Db, ctx: AccountingContext, input: { billId: string; memo: string; deltas: Array<{ billLineId: string; itemId: string; cents: number; reason: string }> }) {
  const items = new Map((await db.inventoryItem.findMany({ where: { id: { in: input.deltas.map((d) => d.itemId) } } })).map((i) => [i.id, i]));
  const balances = await itemBalances(db, ctx.companyId, [...items.keys()]);
  const lines: MovementInput[] = [];
  for (const d of input.deltas) {
    const item = items.get(d.itemId)!;
    const b = balances.get(d.itemId);
    // Value can't sit on an empty shelf (or go negative): expense it to COGS instead.
    const toCogs = !b || b.qty <= 0 || b.valueCents + d.cents < 0;
    lines.push({
      itemId: d.itemId, locationId: item.defaultLocationId, qtyDelta: 0, valueDeltaCents: d.cents, reason: d.reason,
      billLineId: d.billLineId || null, offsetAccountId: null,
    });
    if (toCogs) {
      lines.push({ itemId: d.itemId, locationId: item.defaultLocationId, qtyDelta: 0, valueDeltaCents: -d.cents, reason: 'Stock already used: variance to cost of goods sold', offsetAccountId: item.cogsAccountId });
    }
  }
  const latest = [...balances.values()].map((b) => b.lastDate).filter(Boolean).sort().at(-1);
  const date = latest && latest > ctx.businessDate ? latest : ctx.businessDate;
  return recordTransaction(db, { ...ctx, businessDate: date }, { type: 'COST_ADJUSTMENT', date, memo: input.memo, billId: input.billId, lines });
}

// ── Reconciliation ─────────────────────────────────────────────────────────

/**
 * GL 1200 vs the stock subledger. Two timing differences explain the gap:
 * goods received but not yet invoiced (in stock, not yet in the GL) and inventory-account
 * invoices with no stock record (in the GL, never received into stock).
 */
export async function reconciliation(db: Db, companyId: string) {
  const [glAgg, subAgg, opening] = await Promise.all([
    db.journalLine.aggregate({ where: { account: { companyId, code: INVENTORY_CODE }, entry: { status: 'POSTED' } }, _sum: { debitCents: true, creditCents: true } }),
    db.inventoryMovement.aggregate({ where: { item: { companyId, valuation: 'ASSET' } }, _sum: { valueDeltaCents: true } }),
    db.inventoryTransaction.findFirst({ where: { companyId, type: 'OPENING' }, orderBy: { date: 'asc' } }),
  ]);
  const gl = (glAgg._sum.debitCents ?? 0) - (glAgg._sum.creditCents ?? 0);
  const subledger = subAgg._sum.valueDeltaCents ?? 0;
  const approved = { status: { notIn: ['DRAFT', 'VOID'] } };

  // Received, not yet invoiced: PO lines for stocked items, (received − approved-invoiced) × PO price.
  const poLines = await db.purchaseOrderLine.findMany({
    where: { po: { companyId }, item: { inventoryItem: { valuation: 'ASSET' } } },
    include: { po: true, receiptLines: true, billLines: { where: { bill: approved } } },
  });
  const pending: Array<{ poId: string; poNumber: string; description: string; quantity: number; cents: number }> = [];
  let receivedNotInvoiced = 0;
  for (const l of poLines) {
    const received = l.receiptLines.reduce((s, r) => s + r.quantityReceived, 0);
    const invoiced = l.billLines.reduce((s, b) => s + (b.quantity ?? 0), 0);
    const cents = (received - invoiced) * l.unitPriceCents;
    if (cents) {
      receivedNotInvoiced += cents;
      pending.push({ poId: l.poId, poNumber: l.po.poNumber, description: l.description, quantity: received - invoiced, cents });
    }
  }

  // Invoiced to inventory with no stock record (after the opening count).
  const since = opening ? opening.date : new Date(0);
  const billLines = await db.vendorBillLine.findMany({
    where: { account: { code: INVENTORY_CODE }, bill: { companyId, ...approved, issueDate: { gt: since } } },
    include: { bill: { include: { vendor: true } }, poLine: { include: { item: { include: { inventoryItem: true } } } } },
  });
  const allocatedLineIds = new Set((await db.inventoryMovement.findMany({ where: { billLineId: { in: billLines.map((l) => l.id) } }, select: { billLineId: true } })).map((m) => m.billLineId));
  const receivedAgainst = await db.inventoryMovement.groupBy({ by: ['transactionId'], where: { transaction: { type: 'RECEIPT', billId: { in: billLines.map((l) => l.billId) } } }, _sum: { valueDeltaCents: true } });
  const receiptTxns = await db.inventoryTransaction.findMany({ where: { id: { in: receivedAgainst.map((r) => r.transactionId) } } });
  const receivedByBill = new Map<string, number>();
  for (const r of receivedAgainst) {
    const t = receiptTxns.find((x) => x.id === r.transactionId)!;
    receivedByBill.set(t.billId!, (receivedByBill.get(t.billId!) ?? 0) + (r._sum.valueDeltaCents ?? 0));
  }
  const unstockedByBill = new Map<string, { billId: string; billNumber: string; vendor: string; cents: number }>();
  for (const l of billLines) {
    const linked = l.poLine?.item?.inventoryItem?.valuation === 'ASSET' || allocatedLineIds.has(l.id);
    if (linked) continue;
    const row = unstockedByBill.get(l.billId) ?? { billId: l.billId, billNumber: l.bill.billNumber, vendor: l.bill.vendor.name, cents: 0 };
    row.cents += l.amountCents;
    unstockedByBill.set(l.billId, row);
  }
  for (const row of unstockedByBill.values()) row.cents -= receivedByBill.get(row.billId) ?? 0;
  const unstocked = [...unstockedByBill.values()].filter((r) => r.cents !== 0);
  const invoicedNotStocked = unstocked.reduce((s, r) => s + r.cents, 0);

  const expectedGl = subledger - receivedNotInvoiced + invoicedNotStocked;
  return {
    glCents: gl,
    subledgerCents: subledger,
    receivedNotInvoicedCents: receivedNotInvoiced,
    invoicedNotStockedCents: invoicedNotStocked,
    unexplainedCents: gl - expectedGl,
    ties: gl === expectedGl,
    pending,
    unstocked,
    cutover: opening ? addDays(toIsoDay(opening.date), 1) : null,
  };
}
