import { allocate, issue, receive, adjustValue, type StockState, EMPTY } from '../../../services/inventory/costing';
import { CATALOG, PO_START, type OrderLineSpec } from '../catalog';
import type { AccountCode } from '../chartOfAccounts';
import { AS_OF } from '../constants';
import { addDays, daysBetween, weekday, type IsoDay } from '../dates';
import { INVENTORY_ITEMS, type InventoryItemSeed } from '../inventoryItems';
import type { BillRecord } from './bills';
import type { InvoiceRecord } from './catering';
import { COGS_ACCOUNTS, cogsRatio, type CogsCategory } from './expenses';
import type { LedgerBuilder } from './ledger';
import type { DailySalesRecord } from './sales';

export const SHRINK_ACCOUNT: AccountCode = '5050';
/** Opening physical count, the evening before perpetual inventory began. */
export const OPENING_COUNT_DATE: IsoDay = addDays(PO_START, -1);

export interface SimMovement {
  sku: string;
  location: string;
  qtyDelta: number;
  valueDeltaCents: number;
  unitCostCents: number;
  expiresOn?: IsoDay | null;
  expectedQty?: number;
  countedQty?: number;
  reason?: string;
  reviewed?: { on: IsoDay; note: string };
  /** For receipts: the supplier bill and the PO line index (excluding invoice-only lines). */
  billNumber?: string;
  poLineIndex?: number;
  /** For cost adjustments: the bill line index. */
  billLineIndex?: number;
}

export interface SimTransaction {
  type: 'OPENING' | 'RECEIPT' | 'CONSUMPTION' | 'ADJUSTMENT' | 'DAMAGE' | 'EXPIRED' | 'TRANSFER' | 'COST_ADJUSTMENT';
  date: IsoDay;
  memo: string;
  by: string;
  entryId: string | null;
  billNumber?: string;
  movements: SimMovement[];
}

/** Days of stock on the shelf on the opening count, by COGS bucket (used to split the GL balance). */
const OPENING_COVER_DAYS: Record<CogsCategory, number> = { coffee: 5, dairy: 7, food: 6, packaging: 12, beverageSupplies: 9 };

/** Story beats layered onto the routine weekly counts. */
const EVENTS = {
  damagedLids: { date: '2026-10-07', sku: 'LID-CS', qty: 1000, memo: 'Case of sip lids crushed on the delivery dolly' },
  expiredMilk: { date: '2026-11-04', sku: 'WHL-GAL', qty: 4, memo: 'Whole milk past date after the Nov 2 fridge temperature issue' },
  /** 16 oz hot cup usage spiked in the week of Nov 16 (cups pulled for catering without being logged). */
  cupSpike: { weekEnding: '2026-11-22', sku: 'CUP16-CS', factor: 1.6 },
  /** Nov 22 count: one 5 lb bag of espresso fewer than the system expected; not yet explained. */
  espressoShort: { date: '2026-11-22', sku: 'ESP-5LB', qty: 5 },
  /** October count found two extra cartons of almond milk misplaced in the bar fridge; reviewed. */
  almondFound: { date: '2026-10-18', sku: 'ALM-HG', qty: 2 },
  /** Half & half is a slow mover after the Nov 2 delivery: usage drops while the bar trials oat-only lattes. */
  slowHalfAndHalf: { from: '2026-11-02', factor: 0.35 },
  transfers: [
    { date: '2026-10-30', sku: 'RTL-12OZ', qty: 8, from: 'DRY', to: 'RETAIL', memo: 'Restocked retail shelf for the weekend' },
    { date: '2026-11-19', sku: 'RTL-12OZ', qty: 10, from: 'DRY', to: 'RETAIL', memo: 'Holiday retail display' },
  ],
};

const assetItems = INVENTORY_ITEMS.filter((i) => i.cogs);
const shareOf = (item: InventoryItemSeed) => {
  const cat = CATALOG[item.vendor]!.find((c) => c.sku === item.sku)!;
  return cat.share;
};
const priceOf = (item: InventoryItemSeed) => CATALOG[item.vendor]!.find((c) => c.sku === item.sku)!.unitPriceCents;
const unitCost = (item: InventoryItemSeed) => priceOf(item) / item.packSize;

/** Sundays from the first week after the cutover through the last count before the business date. */
function countDays(): IsoDay[] {
  const days: IsoDay[] = [];
  for (let d = PO_START; d <= AS_OF; d = addDays(d, 1)) if (weekday(d) === 0) days.push(d);
  return days;
}

/**
 * Perpetual inventory from the cutover: opening count, PO receipts at PO cost, invoice price
 * variances on approval, weekly usage at weighted average, and the occasional write-off.
 * Posts every GL effect to the ledger so 1200 equals the subledger to the cent.
 */
export function simulateInventory(ledger: LedgerBuilder, bills: BillRecord[], sales: DailySalesRecord[], invoices: InvoiceRecord[]) {
  const txns: SimTransaction[] = [];
  const state = new Map<string, StockState>(INVENTORY_ITEMS.map((i) => [i.sku, EMPTY]));
  /** Per-location quantities. */
  const where = new Map<string, Map<string, number>>(INVENTORY_ITEMS.map((i) => [i.sku, new Map()]));
  const item = (sku: string) => INVENTORY_ITEMS.find((i) => i.sku === sku)!;
  const at = (sku: string, loc: string) => where.get(sku)!.get(loc) ?? 0;
  const move = (sku: string, loc: string, q: number) => where.get(sku)!.set(loc, at(sku, loc) + q);

  const salesByDay = new Map<IsoDay, number>();
  for (const s of sales) salesByDay.set(s.date, (salesByDay.get(s.date) ?? 0) + s.netCents);
  for (const i of invoices) salesByDay.set(i.issueDate, (salesByDay.get(i.issueDate) ?? 0) + i.subtotalCents);

  // ── Opening count ──
  const glOpening = ledger.balance('1200', OPENING_COUNT_DATE);
  const weights = Object.fromEntries((Object.keys(COGS_ACCOUNTS) as CogsCategory[]).map((c) => [c, OPENING_COVER_DAYS[c] * cogsRatio(c, OPENING_COUNT_DATE)])) as Record<CogsCategory, number>;
  const weightTotal = Object.values(weights).reduce((s, w) => s + w, 0);
  const opening: SimMovement[] = [];
  for (const it of assetItems) {
    const catValue = (glOpening * weights[it.cogs!]) / weightTotal;
    const qty = Math.max(0, Math.floor((catValue * shareOf(it)) / unitCost(it)));
    if (!qty) continue;
    const value = Math.round(qty * unitCost(it));
    state.set(it.sku, receive(state.get(it.sku)!, qty, value));
    move(it.sku, it.location, qty);
    opening.push({ sku: it.sku, location: it.location, qtyDelta: qty, valueDeltaCents: value, unitCostCents: unitCost(it), expiresOn: it.shelfLifeDays ? addDays(OPENING_COUNT_DATE, Math.min(5, it.shelfLifeDays)) : null, reason: 'Opening physical count' });
  }
  for (const it of INVENTORY_ITEMS.filter((i) => i.expensed)) {
    const qty = Math.round(it.parLevel * 0.6);
    move(it.sku, it.location, qty);
    opening.push({ sku: it.sku, location: it.location, qtyDelta: qty, valueDeltaCents: 0, unitCostCents: 0, reason: 'Opening physical count' });
  }
  const countedValue = opening.reduce((s, m) => s + m.valueDeltaCents, 0);
  const variance = glOpening - countedValue; // positive: the books carried more than the shelves held
  const varianceEntry = variance !== 0
    ? ledger.post({
        date: OPENING_COUNT_DATE, source: 'INVENTORY', reference: 'INV-COUNT-OPEN',
        memo: 'Opening inventory count – variance to book (perpetual inventory begins)',
        lines: variance > 0
          ? [{ account: SHRINK_ACCOUNT, debit: variance }, { account: '1200', credit: variance }]
          : [{ account: '1200', debit: -variance }, { account: SHRINK_ACCOUNT, credit: -variance }],
      })
    : null;
  txns.push({ type: 'OPENING', date: OPENING_COUNT_DATE, memo: `Opening count: ${opening.length} items, book ${(glOpening / 100).toFixed(2)} vs counted ${(countedValue / 100).toFixed(2)}`, by: 'Tendai Moyo', entryId: varianceEntry, movements: opening });

  // ── Day-by-day events ──
  const itemized = bills.filter((b) => b.lines && b.issueDate >= PO_START).sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  const counts = new Set(countDays());
  const cleaningBills = bills.filter((b) => b.vendorKey === 'cleaning' && b.issueDate >= PO_START);
  let periodStart = PO_START;
  let week = 0;

  const issueFrom = (sku: string, qty: number, prefer: string): Array<{ loc: string; qty: number }> => {
    const it = item(sku);
    const order = [prefer, ...[...where.get(sku)!.keys()].filter((l) => l !== prefer)];
    const out: Array<{ loc: string; qty: number }> = [];
    let left = qty;
    for (const loc of order) {
      const take = Math.min(left, at(sku, loc));
      if (take > 0) { out.push({ loc, qty: take }); left -= take; }
      if (!left) break;
    }
    if (left) throw new Error(`Simulated ${it.sku} would go negative`);
    return out;
  };

  /** Outbound movement at weighted average; returns movements and the cost relieved. */
  const outbound = (sku: string, qty: number, extra: Partial<SimMovement> = {}) => {
    const it = item(sku);
    const valued = Boolean(it.cogs);
    const { state: next, costCents } = valued ? issue(state.get(sku)!, qty) : { state: state.get(sku)!, costCents: 0 };
    state.set(sku, next);
    const parts = issueFrom(sku, qty, it.sellFrom ?? it.location);
    // Split the cost across locations proportionally (exact cents).
    const split = allocate(costCents, parts.map((p) => p.qty));
    return parts.map((p, i) => {
      move(sku, p.loc, -p.qty);
      return { sku, location: p.loc, qtyDelta: -p.qty, valueDeltaCents: -split[i]!, unitCostCents: costCents / qty, ...extra } satisfies SimMovement;
    });
  };

  const postRelief = (date: IsoDay, reference: string, memo: string, byAccount: Map<AccountCode, number>) => {
    const total = [...byAccount.values()].reduce((s, v) => s + v, 0);
    if (total <= 0) return null;
    return ledger.post({
      date, source: 'INVENTORY', reference, memo,
      lines: [...[...byAccount.entries()].filter(([, v]) => v > 0).map(([account, v]) => ({ account, debit: v })), { account: '1200' as AccountCode, credit: total }],
    });
  };

  for (let d = PO_START; d <= AS_OF; d = addDays(d, 1)) {
    // Supplier deliveries (receipt at PO cost), then the invoice is approved the same day.
    for (const b of itemized.filter((x) => x.issueDate === d)) {
      const lines = b.lines!.filter((l) => !l.invoiceOnly);
      const movements: SimMovement[] = lines.map((l, idx) => {
        const it = item(l.sku!);
        const qty = l.quantity * it.packSize;
        const value = l.quantity * l.poUnitCents;
        state.set(it.sku, receive(state.get(it.sku)!, qty, value));
        move(it.sku, it.location, qty);
        return { sku: it.sku, location: it.location, qtyDelta: qty, valueDeltaCents: value, unitCostCents: value / qty, expiresOn: it.shelfLifeDays ? addDays(d, it.shelfLifeDays) : null, billNumber: b.billNumber, poLineIndex: idx };
      });
      txns.push({ type: 'RECEIPT', date: d, memo: `Received ${b.description.toLowerCase()} (${b.billNumber})`, by: b.vendorKey === 'dairy' || b.vendorKey === 'bakery' ? 'Kwame Mensah' : 'Wanjiru Kamau', entryId: null, billNumber: b.billNumber, movements });
      const adj = costAdjustments(b.lines!);
      if (adj.length) {
        const adjMoves = adj.map((a) => {
          const it = item(a.sku);
          state.set(it.sku, adjustValue(state.get(it.sku)!, a.cents));
          return { sku: it.sku, location: it.location, qtyDelta: 0, valueDeltaCents: a.cents, unitCostCents: 0, reason: a.reason, billNumber: b.billNumber, billLineIndex: a.billLineIndex } satisfies SimMovement;
        });
        txns.push({ type: 'COST_ADJUSTMENT', date: d, memo: `Invoice ${b.billNumber} approved: billed cost differs from PO`, by: 'Tendai Moyo', entryId: null, billNumber: b.billNumber, movements: adjMoves });
      }
    }

    // Expensed cleaning supplies arrive with Sparkline's monthly bill.
    for (const b of cleaningBills.filter((x) => x.issueDate === d)) {
      const movements = INVENTORY_ITEMS.filter((i) => i.expensed).flatMap((it) => {
        const qty = Math.max(0, it.parLevel - at(it.sku, it.location) - (it.sku === 'CAFIZA-20' && d >= '2026-11-01' ? 2 : 0));
        if (!qty) return [];
        move(it.sku, it.location, qty);
        return [{ sku: it.sku, location: it.location, qtyDelta: qty, valueDeltaCents: 0, unitCostCents: 0, reason: `Expensed on ${b.billNumber}` } satisfies SimMovement];
      });
      if (movements.length) txns.push({ type: 'RECEIPT', date: d, memo: `Received janitorial supplies (${b.billNumber}, expensed to 6410)`, by: 'Wanjiru Kamau', entryId: null, billNumber: b.billNumber, movements });
    }

    for (const t of EVENTS.transfers.filter((x) => x.date === d)) {
      move(t.sku, t.from, -t.qty);
      move(t.sku, t.to, t.qty);
      if (at(t.sku, t.from) < 0) throw new Error('Transfer exceeds stock');
      const v = Math.round(t.qty * (state.get(t.sku)!.valueCents / state.get(t.sku)!.qty));
      txns.push({ type: 'TRANSFER', date: d, memo: t.memo, by: 'Wanjiru Kamau', entryId: null, movements: [
        { sku: t.sku, location: t.from, qtyDelta: -t.qty, valueDeltaCents: 0, unitCostCents: v / t.qty },
        { sku: t.sku, location: t.to, qtyDelta: t.qty, valueDeltaCents: 0, unitCostCents: v / t.qty },
      ] });
    }

    const writeOff = (type: 'DAMAGE' | 'EXPIRED', ev: { date: string; sku: string; qty: number; memo: string }, ref: string) => {
      const moves = outbound(ev.sku, ev.qty, { reason: ev.memo });
      const cost = -moves.reduce((s, m) => s + m.valueDeltaCents, 0);
      const entryId = postRelief(d, ref, `Inventory write-off – ${ev.memo}`, new Map([[SHRINK_ACCOUNT, cost]]));
      txns.push({ type, date: d, memo: ev.memo, by: 'Kwame Mensah', entryId, movements: moves });
    };
    if (d === EVENTS.damagedLids.date) writeOff('DAMAGE', EVENTS.damagedLids, 'INV-DMG-2610');
    if (d === EVENTS.expiredMilk.date) writeOff('EXPIRED', EVENTS.expiredMilk, 'INV-EXP-2611');

    // Weekly Sunday count: usage since the last count, at weighted average.
    if (counts.has(d)) {
      week += 1;
      const days = daysBetween(periodStart, d);
      const byAccount = new Map<AccountCode, number>();
      const movements: SimMovement[] = [];
      for (const it of assetItems) {
        const value = days.reduce((s, day) => s + (salesByDay.get(day) ?? 0) * cogsRatio(it.cogs!, day), 0) * shareOf(it);
        const s = state.get(it.sku)!;
        const avg = s.qty ? s.valueCents / s.qty : unitCost(it);
        let units = Math.round(value / avg);
        if (it.sku === EVENTS.cupSpike.sku && d === EVENTS.cupSpike.weekEnding) units = Math.round(units * EVENTS.cupSpike.factor);
        if (it.sku === 'HH-QT' && d > EVENTS.slowHalfAndHalf.from) units = Math.round(units * EVENTS.slowHalfAndHalf.factor);
        units = Math.min(units, s.qty);
        if (units <= 0) continue;
        const moves = outbound(it.sku, units, { reason: 'Weekly usage (count)' });
        movements.push(...moves);
        const acct = COGS_ACCOUNTS[it.cogs!];
        byAccount.set(acct, (byAccount.get(acct) ?? 0) - moves.reduce((sum, m) => sum + m.valueDeltaCents, 0));
      }
      for (const it of INVENTORY_ITEMS.filter((i) => i.expensed)) {
        const units = Math.min(it.expensed!.weeklyUsage[(week - 1) % it.expensed!.weeklyUsage.length]!, at(it.sku, it.location));
        if (units > 0) movements.push(...outbound(it.sku, units, { reason: 'Weekly usage (count)' }));
      }
      const entryId = postRelief(d, `INV-USE-${d}`, `Inventory usage – week ending ${d} (cost of goods sold)`, byAccount);
      txns.push({ type: 'CONSUMPTION', date: d, memo: `Weekly count: usage ${periodStart} to ${d}`, by: 'Wanjiru Kamau', entryId, movements });

      // Count adjustments found on the same count.
      const countAdj = (ev: { sku: string; qty: number }, sign: 1 | -1, review: { on: IsoDay; note: string } | undefined, ref: string, memo: string) => {
        const it = item(ev.sku);
        const expected = state.get(it.sku)!.qty;
        let moves: SimMovement[];
        let cost: number;
        if (sign < 0) {
          moves = outbound(it.sku, ev.qty, { reason: memo, expectedQty: expected, countedQty: expected - ev.qty, reviewed: review });
          cost = -moves.reduce((s, m) => s + m.valueDeltaCents, 0);
        } else {
          const s = state.get(it.sku)!;
          cost = Math.round(ev.qty * (s.valueCents / s.qty));
          state.set(it.sku, receive(s, ev.qty, cost));
          move(it.sku, it.location, ev.qty);
          moves = [{ sku: it.sku, location: it.location, qtyDelta: ev.qty, valueDeltaCents: cost, unitCostCents: cost / ev.qty, reason: memo, expectedQty: expected, countedQty: expected + ev.qty, reviewed: review, expiresOn: it.shelfLifeDays ? addDays(d, 10) : null }];
        }
        const entryId = sign < 0
          ? postRelief(d, ref, `Inventory count adjustment – ${memo}`, new Map([[SHRINK_ACCOUNT, cost]]))
          : ledger.post({ date: d, source: 'INVENTORY', reference: ref, memo: `Inventory count adjustment – ${memo}`, lines: [{ account: '1200', debit: cost }, { account: SHRINK_ACCOUNT, credit: cost }] });
        txns.push({ type: 'ADJUSTMENT', date: d, memo, by: 'Wanjiru Kamau', entryId, movements: moves });
      };
      if (d === EVENTS.espressoShort.date) countAdj(EVENTS.espressoShort, -1, undefined, 'INV-CNT-2611', 'Count short: house espresso');
      if (d === EVENTS.almondFound.date) countAdj(EVENTS.almondFound, 1, { on: '2026-10-19', note: 'Two cartons had been put in the bar fridge after the Oct 12 delivery and missed in earlier counts.' }, 'INV-CNT-2610', 'Count over: almond milk found in bar fridge');
      periodStart = addDays(d, 1);
    }
  }

  return { transactions: txns, finalState: state };
}

/**
 * Billed cost minus PO cost, per line, recognized when the invoice is approved. Invoice-only
 * charges (freight, surcharges) are allocated across the delivered lines by value.
 */
export function costAdjustments(lines: OrderLineSpec[]): Array<{ sku: string; cents: number; reason: string; billLineIndex: number }> {
  const out: Array<{ sku: string; cents: number; reason: string; billLineIndex: number }> = [];
  const goods = lines.map((l, i) => ({ l, i })).filter(({ l }) => !l.invoiceOnly);
  for (const { l, i } of goods) {
    const diff = l.quantity * (l.billedUnitCents - l.poUnitCents);
    if (diff) out.push({ sku: l.sku!, cents: diff, reason: `Billed ${(l.billedUnitCents / 100).toFixed(2)} vs PO ${(l.poUnitCents / 100).toFixed(2)}`, billLineIndex: i });
  }
  for (const { l, i } of lines.map((l, i) => ({ l, i })).filter(({ l }) => l.invoiceOnly)) {
    const charge = l.quantity * l.billedUnitCents;
    const split = allocate(charge, goods.map(({ l: g }) => g.quantity * g.poUnitCents));
    goods.forEach(({ l: g }, k) => {
      if (split[k]) out.push({ sku: g.sku!, cents: split[k]!, reason: `${l.description} allocated by value`, billLineIndex: i });
    });
  }
  return out;
}
