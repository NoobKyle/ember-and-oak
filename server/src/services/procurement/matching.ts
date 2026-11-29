import type { MatchIssueType, MatchStatus } from '@ember/shared';
import { formatCents } from '@ember/shared';
import type { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { daysBetween, toIsoDay } from '../../utils/dates';
import { conflict, type Db } from '../accounting/context';

// ── Pure three-way match ──────────────────────────────────────────────────

/** A billed unit price may differ from the PO price by up to 1% or $0.05, whichever is larger. */
export const PRICE_TOLERANCE_BPS = 100;
export const PRICE_TOLERANCE_MIN_CENTS = 5;
/** Two invoices for the same amount this close together are treated as a possible duplicate. */
export const DUPLICATE_WINDOW_DAYS = 3;

export interface MatchPoLine {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unitPriceCents: number;
  /** Accepted quantity on goods receipts. */
  receivedQty: number;
  /** Quantity already on other approved invoices for this PO line. */
  invoicedQty: number;
}

export interface MatchBillLine {
  poLineId: string | null;
  description: string;
  quantity: number | null;
  unitPriceCents: number | null;
  amountCents: number;
}

export interface DuplicateCandidate {
  id: string;
  billNumber: string;
  amountCents: number;
  issueDate: string;
  purchaseOrderId: string | null;
}

export interface MatchInput {
  billNumber: string;
  amountCents: number;
  issueDate: string;
  purchaseOrderId: string | null;
  requiresPo: boolean;
  poLines: MatchPoLine[];
  lines: MatchBillLine[];
  /** Other non-void invoices from the same vendor. */
  others: DuplicateCandidate[];
}

export interface FoundIssue {
  type: MatchIssueType;
  key: string;
  poLineId: string | null;
  expected: string | null;
  actual: string | null;
  varianceCents: number;
  message: string;
}

export const normalizeInvoiceNumber = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
const money = (c: number) => formatCents(c);
const INVARIANT_UNITS = new Set(['dozen', 'each', 'lb', 'oz']);
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 || unit.endsWith('s') || INVARIANT_UNITS.has(unit) ? '' : 's'}`;

export function priceWithinTolerance(poUnitCents: number, billedUnitCents: number): boolean {
  const tolerance = Math.max(PRICE_TOLERANCE_MIN_CENTS, Math.round((poUnitCents * PRICE_TOLERANCE_BPS) / 10_000));
  return Math.abs(billedUnitCents - poUnitCents) <= tolerance;
}

/**
 * Compares a vendor invoice with its purchase order and goods receipts.
 * Returns every discrepancy; an empty list means the invoice matches.
 */
export function findMatchIssues(input: MatchInput): FoundIssue[] {
  const issues: FoundIssue[] = [];

  // Duplicate invoices: same number, or same amount within a few days (for the same PO, or both without one).
  const number = normalizeInvoiceNumber(input.billNumber);
  for (const o of input.others) {
    if (normalizeInvoiceNumber(o.billNumber) === number) {
      issues.push({
        type: 'DUPLICATE', key: `DUPLICATE:${o.id}`, poLineId: null, expected: null, actual: o.billNumber, varianceCents: input.amountCents,
        message: `Invoice number ${input.billNumber} is already on file (dated ${o.issueDate}, ${money(o.amountCents)}).`,
      });
    } else if (
      o.amountCents === input.amountCents &&
      Math.abs(daysBetween(o.issueDate, input.issueDate)) <= DUPLICATE_WINDOW_DAYS &&
      o.purchaseOrderId === input.purchaseOrderId
    ) {
      issues.push({
        type: 'DUPLICATE', key: `DUPLICATE:${o.id}`, poLineId: null, expected: null, actual: o.billNumber, varianceCents: input.amountCents,
        message: `Same amount (${money(o.amountCents)}) as invoice ${o.billNumber} dated ${o.issueDate}. Possible duplicate.`,
      });
    }
  }

  // A re-sent invoice is one problem, not one per line: report the duplicate alone.
  if (issues.some((i) => i.type === 'DUPLICATE' && i.message.startsWith('Invoice number'))) return issues;

  if (!input.purchaseOrderId) {
    if (input.requiresPo) {
      issues.push({
        type: 'MISSING_PO', key: 'MISSING_PO', poLineId: null, expected: 'Purchase order', actual: 'None', varianceCents: input.amountCents,
        message: 'This vendor must invoice against a purchase order, but none is referenced.',
      });
    }
    return issues;
  }

  const poLines = new Map(input.poLines.map((l) => [l.id, l]));
  const billedQty = new Map<string, { quantity: number; unitPriceCents: number }>();

  for (const line of input.lines) {
    const po = line.poLineId ? poLines.get(line.poLineId) : undefined;
    if (!po) {
      issues.push({
        type: 'PRICE', key: `PRICE:extra:${line.description.toLowerCase()}`, poLineId: null, expected: 'Not on PO', actual: money(line.amountCents),
        varianceCents: line.amountCents, message: `“${line.description}” (${money(line.amountCents)}) is not on the purchase order.`,
      });
      continue;
    }
    if (line.quantity === null || line.unitPriceCents === null) continue;
    const prev = billedQty.get(po.id);
    billedQty.set(po.id, { quantity: (prev?.quantity ?? 0) + line.quantity, unitPriceCents: line.unitPriceCents });

    if (!priceWithinTolerance(po.unitPriceCents, line.unitPriceCents)) {
      const diff = line.unitPriceCents - po.unitPriceCents;
      issues.push({
        type: 'PRICE', key: `PRICE:${po.id}`, poLineId: po.id, expected: money(po.unitPriceCents), actual: money(line.unitPriceCents),
        varianceCents: diff * line.quantity,
        message: `${po.description}: billed ${money(line.unitPriceCents)} per ${po.unit}, PO price is ${money(po.unitPriceCents)} (${diff > 0 ? '+' : ''}${money(diff * line.quantity)}).`,
      });
    }
  }

  for (const [poLineId, billed] of billedQty) {
    const po = poLines.get(poLineId)!;
    const available = Math.max(0, po.receivedQty - po.invoicedQty);
    if (billed.quantity > available) {
      const excess = billed.quantity - available;
      const detail = po.receivedQty === 0
        ? 'nothing has been received yet'
        : po.invoicedQty
          ? `only ${available} remain uninvoiced (${po.receivedQty} received, ${po.invoicedQty} already invoiced)`
          : `only ${plural(po.receivedQty, po.unit)} received`;
      issues.push({
        type: 'QUANTITY', key: `QUANTITY:${po.id}`, poLineId: po.id, expected: String(available), actual: String(billed.quantity),
        varianceCents: excess * billed.unitPriceCents,
        message: `${po.description}: billed ${plural(billed.quantity, po.unit)}, but ${detail}.`,
      });
    }
  }
  return issues;
}

// ── Persistence ───────────────────────────────────────────────────────────

const APPROVED_BILL = ['OPEN', 'PARTIAL', 'PAID'];

type BillForMatch = Prisma.VendorBillGetPayload<{ include: { lines: true; vendor: true } }>;

async function buildInput(db: Db, bill: BillForMatch): Promise<MatchInput> {
  const poLines = bill.purchaseOrderId ? await db.purchaseOrderLine.findMany({ where: { poId: bill.purchaseOrderId } }) : [];
  const invoiced = poLines.length
    ? await db.vendorBillLine.groupBy({
        by: ['poLineId'],
        where: { poLineId: { in: poLines.map((l) => l.id) }, billId: { not: bill.id }, bill: { status: { in: APPROVED_BILL } } },
        _sum: { quantity: true },
      })
    : [];
  const invoicedBy = new Map(invoiced.map((g) => [g.poLineId!, g._sum.quantity ?? 0]));
  const others = await db.vendorBill.findMany({
    where: { vendorId: bill.vendorId, id: { not: bill.id }, status: { not: 'VOID' } },
    select: { id: true, billNumber: true, amountCents: true, issueDate: true, purchaseOrderId: true },
  });
  return {
    billNumber: bill.billNumber,
    amountCents: bill.amountCents,
    issueDate: toIsoDay(bill.issueDate),
    purchaseOrderId: bill.purchaseOrderId,
    requiresPo: bill.vendor.requiresPo,
    poLines: poLines.map((l) => ({
      id: l.id, description: l.description, unit: l.unit, quantity: l.quantity, unitPriceCents: l.unitPriceCents,
      receivedQty: l.receivedQty, invoicedQty: invoicedBy.get(l.id) ?? 0,
    })),
    lines: bill.lines.map((l) => ({ poLineId: l.poLineId, description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
    others: others.map((o) => ({ ...o, issueDate: toIsoDay(o.issueDate) })),
  };
}

/**
 * Re-runs the three-way match for a draft invoice and reconciles stored issues:
 * new discrepancies open, ones that disappeared are marked CORRECTED, accepted ones stay accepted.
 */
export async function rematchBill(db: Db, billId: string, opts: { today: string; force?: boolean }): Promise<MatchStatus> {
  const bill = await db.vendorBill.findUniqueOrThrow({ where: { id: billId }, include: { lines: true, vendor: true } });
  if (bill.status !== 'DRAFT' && !opts.force) return bill.matchStatus as MatchStatus;
  const found = findMatchIssues(await buildInput(db, bill));
  const existing = await db.invoiceMatchIssue.findMany({ where: { billId } });
  const byKey = new Map(existing.map((e) => [e.key, e]));
  const today = new Date(`${opts.today}T12:00:00.000Z`);

  for (const f of found) {
    const prev = byKey.get(f.key);
    const data = { type: f.type, poLineId: f.poLineId, expected: f.expected, actual: f.actual, varianceCents: f.varianceCents, message: f.message };
    if (!prev) await db.invoiceMatchIssue.create({ data: { ...data, billId, key: f.key } });
    else await db.invoiceMatchIssue.update({ where: { id: prev.id }, data: { ...data, ...(prev.resolution === 'CORRECTED' && { resolution: 'OPEN', resolvedOn: null }) } });
  }
  const foundKeys = new Set(found.map((f) => f.key));
  const fixed = existing.filter((e) => e.resolution !== 'CORRECTED' && !foundKeys.has(e.key)).map((e) => e.id);
  if (fixed.length) await db.invoiceMatchIssue.updateMany({ where: { id: { in: fixed } }, data: { resolution: 'CORRECTED', resolvedOn: today } });

  return applyStatus(db, billId, Boolean(bill.purchaseOrderId));
}

async function applyStatus(db: Db, billId: string, hasPo: boolean): Promise<MatchStatus> {
  const issues = await db.invoiceMatchIssue.findMany({ where: { billId, resolution: { in: ['OPEN', 'ACCEPTED'] } } });
  const status: MatchStatus = issues.some((i) => i.resolution === 'OPEN')
    ? 'EXCEPTION'
    : issues.length ? 'OVERRIDDEN' : hasPo ? 'MATCHED' : 'NOT_REQUIRED';
  await db.vendorBill.update({ where: { id: billId }, data: { matchStatus: status, matchedAt: status === 'EXCEPTION' ? null : new Date() } });
  return status;
}

/** Owner accepts a discrepancy with a reason (e.g. an agreed surcharge). Never automatic. */
export async function acceptIssue(db: Db, billId: string, issueId: string, note: string, today: string) {
  const issue = await db.invoiceMatchIssue.findFirst({ where: { id: issueId, billId }, include: { bill: true } });
  if (!issue) throw AppError.notFound('Match issue not found');
  if (issue.bill.status !== 'DRAFT') throw conflict('Only draft invoices can be reviewed');
  if (issue.resolution !== 'OPEN') throw conflict(`This issue is already ${issue.resolution.toLowerCase()}`);
  await db.invoiceMatchIssue.update({ where: { id: issueId }, data: { resolution: 'ACCEPTED', note, resolvedOn: new Date(`${today}T12:00:00.000Z`) } });
  const reason = [issue.bill.overrideReason, `${issue.type}: ${note}`].filter(Boolean).join(' · ');
  await db.vendorBill.update({ where: { id: billId }, data: { overrideReason: reason } });
  return applyStatus(db, billId, Boolean(issue.bill.purchaseOrderId));
}

/** Approval gate: re-match, then refuse anything with an open discrepancy. */
export async function ensureMatched(db: Db, billId: string, today: string) {
  const status = await rematchBill(db, billId, { today });
  if (status === 'EXCEPTION') {
    const open = await db.invoiceMatchIssue.findMany({ where: { billId, resolution: 'OPEN' }, orderBy: { createdAt: 'asc' } });
    throw conflict(
      `Invoice does not match its purchase order and receipts (${open.length} open issue${open.length === 1 ? '' : 's'}). Correct the invoice or accept each difference with a note.`,
      open.map((i) => ({ type: i.type, message: i.message })),
    );
  }
}
