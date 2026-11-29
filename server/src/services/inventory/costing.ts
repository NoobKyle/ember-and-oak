/**
 * Pure inventory math: weighted-average costing, FIFO expiry layers, usage anomalies and reorder sizing.
 * Values are integer cents; quantities are integer stock units.
 */

export interface StockState {
  qty: number;
  valueCents: number;
}

export const EMPTY: StockState = { qty: 0, valueCents: 0 };

export class StockError extends Error {}

/** Current weighted-average unit cost in cents (fractional). */
export const averageCost = (s: StockState) => (s.qty > 0 ? s.valueCents / s.qty : 0);

/**
 * Cost of issuing `qty` units at weighted average. Issuing everything on hand takes all
 * remaining value, so rounding never leaves stray cents behind an empty shelf.
 */
export function issueCost(s: StockState, qty: number): number {
  if (qty <= 0) throw new StockError('Issue quantity must be positive');
  if (qty > s.qty) throw new StockError(`Only ${s.qty} on hand`);
  if (qty === s.qty) return s.valueCents;
  return Math.round((qty * s.valueCents) / s.qty);
}

/** A receipt adds units at their cost; the average blends automatically. */
export const receive = (s: StockState, qty: number, valueCents: number): StockState => ({ qty: s.qty + qty, valueCents: s.valueCents + valueCents });

/** Issue at weighted average; returns the new state and the cost relieved. */
export function issue(s: StockState, qty: number): { state: StockState; costCents: number } {
  const costCents = issueCost(s, qty);
  return { state: { qty: s.qty - qty, valueCents: s.valueCents - costCents }, costCents };
}

/** Value-only change (invoice price variance, freight). Shifts the average without changing units. */
export const adjustValue = (s: StockState, deltaCents: number): StockState => ({ qty: s.qty, valueCents: s.valueCents + deltaCents });

/** Value of a count gain: priced at the current average (or the fallback cost when the shelf was empty). */
export const gainValue = (s: StockState, qty: number, fallbackUnitCents: number) =>
  Math.round(qty * (s.qty > 0 ? averageCost(s) : fallbackUnitCents));

/** Replays signed movements in order and returns the final state; throws on negative stock. */
export function replay(movements: Array<{ qtyDelta: number; valueDeltaCents: number }>): StockState {
  let s = EMPTY;
  for (const m of movements) {
    s = { qty: s.qty + m.qtyDelta, valueCents: s.valueCents + m.valueDeltaCents };
    if (s.qty < 0) throw new StockError('Stock went negative');
  }
  return s;
}

// ── Expiry (FIFO layers) ────────────────────────────────────────────────────

export interface Layer {
  qty: number;
  receivedOn: string;
  expiresOn: string | null;
}

/**
 * Stock is assumed to be used oldest-first. Inbound movements open layers; outbound
 * movements consume the oldest. Returns what is left on the shelf, oldest first.
 */
export function remainingLayers(movements: Array<{ date: string; qtyDelta: number; expiresOn?: string | null }>): Layer[] {
  const layers: Layer[] = [];
  for (const m of movements) {
    if (m.qtyDelta > 0) layers.push({ qty: m.qtyDelta, receivedOn: m.date, expiresOn: m.expiresOn ?? null });
    let out = -Math.min(0, m.qtyDelta);
    while (out > 0 && layers.length) {
      const first = layers[0]!;
      const take = Math.min(first.qty, out);
      first.qty -= take;
      out -= take;
      if (first.qty === 0) layers.shift();
    }
  }
  return layers;
}

export const expiredLayers = (layers: Layer[], today: string) => layers.filter((l) => l.expiresOn !== null && l.expiresOn < today);

// ── Usage anomalies ─────────────────────────────────────────────────────────

export interface UsageCheck {
  flagged: boolean;
  ratio: number | null;
  baselineUnits: number;
  varianceCents: number;
}

/**
 * Flags last week's usage when it is more than 1.5× or under 0.5× the trailing weekly average
 * and the difference is worth at least $25. Needs four weeks of history to judge.
 */
export function checkUsage(lastWeekUnits: number, priorWeeks: number[], unitCents: number, opts = { high: 1.5, low: 0.5, minCents: 25_00 }): UsageCheck {
  if (priorWeeks.length < 4) return { flagged: false, ratio: null, baselineUnits: 0, varianceCents: 0 };
  const baseline = priorWeeks.reduce((s, w) => s + w, 0) / priorWeeks.length;
  if (baseline <= 0) return { flagged: false, ratio: null, baselineUnits: 0, varianceCents: 0 };
  const ratio = lastWeekUnits / baseline;
  const varianceCents = Math.round((lastWeekUnits - baseline) * unitCents);
  const flagged = (ratio > opts.high || ratio < opts.low) && Math.abs(varianceCents) >= opts.minCents;
  return { flagged, ratio, baselineUnits: baseline, varianceCents };
}

// ── Reordering ──────────────────────────────────────────────────────────────

/** Whole purchase packs needed to bring on-hand plus on-order back up to par (at least one pack when reordering). */
export function suggestedPacks(item: { parLevel: number; packSize: number }, onHand: number, onOrder: number): number {
  const short = item.parLevel - onHand - onOrder;
  return Math.max(1, Math.ceil(Math.max(0, short) / Math.max(1, item.packSize)));
}

export type StockStatus = 'OUT' | 'REORDER' | 'LOW' | 'OK';

/** OUT: nothing on hand. REORDER: at or below the reorder point even counting what is on order. LOW: at or below, but an order is coming. */
export function stockStatus(item: { reorderPoint: number }, onHand: number, onOrder: number): StockStatus {
  if (onHand <= 0) return 'OUT';
  if (onHand > item.reorderPoint) return 'OK';
  return onHand + onOrder <= item.reorderPoint ? 'REORDER' : 'LOW';
}

/**
 * Splits an integer amount across weights so the parts sum exactly to the amount
 * (largest-remainder rounding). Zero or empty weights split evenly.
 */
export function allocate(amount: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
  const w = total > 0 ? weights.map((x) => Math.max(0, x)) : weights.map(() => 1);
  const sum = total > 0 ? total : weights.length;
  const sign = amount < 0 ? -1 : 1;
  const abs = Math.abs(amount);
  const raw = w.map((x) => (abs * x) / sum);
  const parts = raw.map(Math.floor);
  let left = abs - parts.reduce((s, p) => s + p, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) parts[order[k]!.i]! += 1;
  return parts.map((p) => p * sign);
}
