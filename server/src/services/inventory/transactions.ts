import type { InventoryTxnInput } from '@ember/shared';
import { inventoryCountSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import type { LineInput } from '../accounting/posting';
import { itemBalances, recordTransaction, SHRINK_CODE, type MovementInput } from './stock';

const accountByCode = async (companyId: string, code: string) => (await prisma.ledgerAccount.findFirstOrThrow({ where: { companyId, code } })).id;

/** Records a manual stock transaction (usage, write-offs, counts, transfers, small purchases). */
export async function createTransaction(ctx: AccountingContext, input: InventoryTxnInput) {
  const items = new Map((await prisma.inventoryItem.findMany({ where: { companyId: ctx.companyId } })).map((i) => [i.id, i]));
  const item = (id: string) => {
    const i = items.get(id);
    if (!i) throw AppError.badRequest('Unknown inventory item');
    return i;
  };
  const shrink = await accountByCode(ctx.companyId, SHRINK_CODE);
  let lines: MovementInput[] = [];
  let extraJournal: LineInput[] = [];
  let billId: string | null = null;

  switch (input.type) {
    case 'CONSUMPTION':
      lines = input.lines.map((l) => ({ itemId: l.itemId, locationId: l.locationId, qtyDelta: -l.quantity, offsetAccountId: item(l.itemId).cogsAccountId, reason: 'Usage' }));
      break;
    case 'DAMAGE':
    case 'EXPIRED':
      lines = input.lines.map((l) => ({ itemId: l.itemId, locationId: l.locationId, qtyDelta: -l.quantity, offsetAccountId: shrink, reason: input.type === 'DAMAGE' ? 'Damaged' : 'Expired' }));
      break;
    case 'ADJUSTMENT':
      lines = input.lines.map((l) => ({ itemId: l.itemId, locationId: l.locationId, qtyDelta: l.direction === 'IN' ? l.quantity : -l.quantity, offsetAccountId: shrink, reason: 'Manual adjustment' }));
      break;
    case 'TRANSFER':
      lines = input.lines.flatMap((l) => {
        item(l.itemId);
        return [
          { itemId: l.itemId, locationId: l.fromLocationId, qtyDelta: -l.quantity, offsetAccountId: null, reason: 'Transfer out' },
          { itemId: l.itemId, locationId: l.toLocationId, qtyDelta: l.quantity, offsetAccountId: null, reason: 'Transfer in' },
        ];
      });
      break;
    case 'RECEIPT': {
      let funding: string | null = null;
      if (input.paidFrom === 'INVOICE') {
        const bill = await prisma.vendorBill.findFirst({ where: { id: input.billId!, companyId: ctx.companyId } });
        if (!bill) throw AppError.badRequest('Vendor invoice not found');
        if (bill.status === 'DRAFT' || bill.status === 'VOID') throw conflict(`Approve ${bill.billNumber} before receiving stock against it (it is ${bill.status.toLowerCase()})`);
        billId = bill.id;
      } else {
        funding = await accountByCode(ctx.companyId, input.paidFrom === 'CARD' ? '2050' : '1000');
      }
      const day = input.date;
      lines = input.lines.map((l) => {
        const it = item(l.itemId);
        const value = l.quantity * l.unitCostCents;
        if (it.valuation === 'EXPENSED' && funding) {
          // Expensed supplies hit the expense account on purchase; the stock record is quantity only.
          extraJournal.push({ accountId: it.cogsAccountId!, debitCents: value, creditCents: 0, memo: it.name }, { accountId: funding, debitCents: 0, creditCents: value });
        }
        return {
          itemId: it.id, locationId: l.locationId, qtyDelta: l.quantity, valueDeltaCents: value, offsetAccountId: funding,
          expiresOn: l.expiresOn ?? (it.shelfLifeDays ? addDaysIso(day, it.shelfLifeDays) : null), reason: input.paidFrom === 'INVOICE' ? 'Received against invoice' : `Paid by ${input.paidFrom.toLowerCase()}`,
        };
      });
      extraJournal = mergeLines(extraJournal);
      break;
    }
  }
  return prisma.$transaction((tx) => recordTransaction(tx, ctx, { type: input.type, date: input.date, memo: input.memo, billId, lines, extraJournal, createdByName: 'Tendai Moyo' }));
}

function addDaysIso(day: string, n: number) {
  const d = fromIsoDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toIsoDay(d);
}

function mergeLines(lines: LineInput[]): LineInput[] {
  const net = new Map<string, number>();
  for (const l of lines) net.set(l.accountId, (net.get(l.accountId) ?? 0) + l.debitCents - l.creditCents);
  return [...net.entries()].filter(([, v]) => v !== 0).map(([accountId, v]) => ({ accountId, debitCents: Math.max(0, v), creditCents: Math.max(0, -v) }));
}

/** A physical count: differences from the system quantity become an adjustment (and a discrepancy to review). */
export async function submitCount(ctx: AccountingContext, input: z.infer<typeof inventoryCountSchema>) {
  const balances = await itemBalances(prisma, ctx.companyId, input.counts.map((c) => c.itemId));
  const shrink = await accountByCode(ctx.companyId, SHRINK_CODE);
  const lines: MovementInput[] = input.counts.flatMap((c) => {
    const expected = balances.get(c.itemId)?.byLocation.get(c.locationId) ?? 0;
    const diff = c.countedQty - expected;
    return diff === 0 ? [] : [{ itemId: c.itemId, locationId: c.locationId, qtyDelta: diff, offsetAccountId: shrink, expectedQty: expected, countedQty: c.countedQty, reason: diff < 0 ? 'Count short' : 'Count over' }];
  });
  if (!lines.length) return { matched: input.counts.length, adjusted: 0, transaction: null };
  const txn = await prisma.$transaction((tx) => recordTransaction(tx, ctx, { type: 'ADJUSTMENT', date: input.date, memo: input.memo, lines, createdByName: 'Tendai Moyo' }));
  return { matched: input.counts.length - lines.length, adjusted: lines.length, transaction: txn };
}

export async function reviewDiscrepancy(ctx: AccountingContext, movementId: string, note: string) {
  const m = await prisma.inventoryMovement.findFirst({ where: { id: movementId, item: { companyId: ctx.companyId } }, include: { item: true } });
  if (!m) throw AppError.notFound('Count adjustment not found');
  if (m.expectedQty === null) throw conflict('Only count adjustments can be reviewed');
  if (m.reviewedAt) throw conflict('Already reviewed');
  const updated = await prisma.inventoryMovement.update({ where: { id: movementId }, data: { reviewedAt: fromIsoDay(ctx.businessDate), reviewedNote: note } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'InventoryMovement', entityId: movementId, summary: `Reviewed count discrepancy on ${m.item.sku}`, changes: { note } });
  return updated;
}

export async function listTransactions(companyId: string, filter: { type?: string; itemId?: string; from?: string; to?: string; limit?: number }) {
  const txns = await prisma.inventoryTransaction.findMany({
    where: {
      companyId, ...(filter.type && { type: filter.type }),
      ...(filter.itemId && { movements: { some: { itemId: filter.itemId } } }),
      ...((filter.from || filter.to) && { date: { ...(filter.from && { gte: fromIsoDay(filter.from) }), ...(filter.to && { lte: fromIsoDay(filter.to) }) } }),
    },
    include: { movements: { include: { item: true } } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: filter.limit ?? 100,
  });
  const entries = new Map((await prisma.journalEntry.findMany({ where: { id: { in: txns.map((t) => t.journalEntryId).filter(Boolean) as string[] } }, select: { id: true, entryNumber: true } })).map((e) => [e.id, e.entryNumber]));
  return txns.map((t) => summarizeTxn(t, entries));
}

function summarizeTxn(t: Awaited<ReturnType<typeof prisma.inventoryTransaction.findMany<{ include: { movements: { include: { item: true } } } }>>>[number], entries: Map<string, number>) {
  const items = [...new Map(t.movements.map((m) => [m.itemId, m.item])).values()];
  return {
    id: t.id, number: t.number, type: t.type, date: toIsoDay(t.date), memo: t.memo, by: t.createdByName,
    itemCount: items.length, itemNames: items.slice(0, 3).map((i) => i.name),
    valueCents: t.movements.filter((m) => m.item.valuation === 'ASSET').reduce((s, m) => s + m.valueDeltaCents, 0),
    entry: t.journalEntryId ? { id: t.journalEntryId, entryNumber: entries.get(t.journalEntryId) ?? 0 } : null,
    billId: t.billId, goodsReceiptId: t.goodsReceiptId,
  };
}

export async function getTransaction(companyId: string, id: string) {
  const t = await prisma.inventoryTransaction.findFirst({ where: { id, companyId }, include: { movements: { include: { item: true, location: true }, orderBy: { seq: 'asc' } } } });
  if (!t) throw AppError.notFound('Inventory transaction not found');
  const [entry, receipt, bill] = await Promise.all([
    t.journalEntryId ? prisma.journalEntry.findUnique({ where: { id: t.journalEntryId }, include: { lines: { include: { account: true } } } }) : null,
    t.goodsReceiptId ? prisma.goodsReceipt.findUnique({ where: { id: t.goodsReceiptId }, include: { po: true } }) : null,
    t.billId ? prisma.vendorBill.findUnique({ where: { id: t.billId } }) : null,
  ]);
  return {
    ...summarizeTxn(t, new Map(entry ? [[entry.id, entry.entryNumber]] : [])),
    movements: t.movements.map((m) => ({
      id: m.id, item: { id: m.item.id, sku: m.item.sku, name: m.item.name, unit: m.item.unit, valuation: m.item.valuation }, location: m.location.name,
      qtyDelta: m.qtyDelta, valueDeltaCents: m.valueDeltaCents, unitCostCents: m.unitCostCents, reason: m.reason,
      expiresOn: m.expiresOn ? toIsoDay(m.expiresOn) : null, expectedQty: m.expectedQty, countedQty: m.countedQty,
      reviewedAt: m.reviewedAt ? toIsoDay(m.reviewedAt) : null, reviewedNote: m.reviewedNote,
    })),
    journal: entry ? entry.lines.map((l) => ({ code: l.account.code, name: l.account.name, debitCents: l.debitCents, creditCents: l.creditCents })) : [],
    purchaseOrder: receipt ? { id: receipt.po.id, poNumber: receipt.po.poNumber, receiptNumber: receipt.receiptNumber } : null,
    bill: bill ? { id: bill.id, billNumber: bill.billNumber } : null,
  };
}
