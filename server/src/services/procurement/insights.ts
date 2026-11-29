import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { conflict, type AccountingContext } from '../accounting/context';
import { billView, OPEN_BILL_STATUSES, payBill } from '../accounting/payables';
import { formatEntryNumber } from '../accounting/posting';
import { poSummary } from './orders';

const SPENDING = ['OPEN', 'PARTIAL', 'PAID'];
/** Categories that are goods suppliers (where concentration risk is about supply, not occupancy). */
export const SUPPLIER_CATEGORIES = ['COFFEE', 'DAIRY', 'FOOD', 'PACKAGING', 'BEVERAGE_SUPPLIES', 'CLEANING', 'EQUIPMENT_SUPPLY'];
export const CONCENTRATION_THRESHOLD_PCT = 30;
const UPCOMING_DAYS = 14;

async function spendByVendor(companyId: string, from: string, to: string) {
  const rows = await prisma.vendorBill.groupBy({
    by: ['vendorId'],
    where: { companyId, status: { in: SPENDING }, issueDate: { gte: fromIsoDay(from), lte: fromIsoDay(to) } },
    _sum: { amountCents: true },
  });
  return new Map(rows.map((r) => [r.vendorId, r._sum.amountCents ?? 0]));
}

/** Share of supplier spend held by each supplier, the top share and the Herfindahl index (0–10,000). */
export function concentration(spend: Array<{ id: string; name: string; cents: number }>) {
  const total = spend.reduce((s, v) => s + v.cents, 0);
  const shares = spend.filter((v) => v.cents > 0).map((v) => ({ ...v, sharePct: total ? (v.cents / total) * 100 : 0 })).sort((a, b) => b.cents - a.cents);
  const hhi = Math.round(shares.reduce((s, v) => s + v.sharePct ** 2, 0));
  const top = shares[0] ?? null;
  return {
    totalCents: total,
    top: top ? { id: top.id, name: top.name, sharePct: Math.round(top.sharePct * 10) / 10 } : null,
    hhi,
    level: hhi >= 2500 ? 'HIGH' : hhi >= 1500 ? 'MODERATE' : 'LOW',
    flagged: shares.filter((s) => s.sharePct > CONCENTRATION_THRESHOLD_PCT).map((s) => ({ id: s.id, name: s.name, sharePct: Math.round(s.sharePct * 10) / 10 })),
  };
}

export async function procurementOverview(companyId: string, today: string) {
  const yearAgo = addDays(today, -364);
  const [vendors, requests, orders, exceptions, openBills, spend] = await Promise.all([
    prisma.vendor.findMany({ where: { companyId }, select: { id: true, name: true, category: true, status: true } }),
    prisma.purchaseRequest.count({ where: { companyId, status: 'SUBMITTED' } }),
    prisma.purchaseOrder.findMany({ where: { companyId, status: { in: ['SUBMITTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'] } }, include: { vendor: true, lines: true }, orderBy: { expectedDate: 'asc' } }),
    prisma.vendorBill.findMany({ where: { companyId, status: 'DRAFT', matchStatus: 'EXCEPTION' }, include: { vendor: true, matchIssues: { where: { resolution: 'OPEN' } } }, orderBy: { issueDate: 'asc' } }),
    prisma.vendorBill.findMany({ where: { companyId, status: { in: OPEN_BILL_STATUSES } }, include: { vendor: true }, orderBy: { dueDate: 'asc' } }),
    spendByVendor(companyId, yearAgo, today),
  ]);
  const open = orders.map((o) => poSummary(o, today));
  const bills = openBills.map((b) => billView(b, today));
  const byVendor = vendors.map((v) => ({ id: v.id, name: v.name, category: v.category, cents: spend.get(v.id) ?? 0 })).filter((v) => v.cents > 0).sort((a, b) => b.cents - a.cents);
  const supplier = concentration(byVendor.filter((v) => SUPPLIER_CATEGORIES.includes(v.category)));
  const top = byVendor.slice(0, 8);
  const other = byVendor.slice(8).reduce((s, v) => s + v.cents, 0);

  return {
    businessDate: today,
    counts: {
      activeVendors: vendors.filter((v) => v.status === 'ACTIVE').length,
      onHold: vendors.filter((v) => v.status === 'ON_HOLD').length,
      requestsToReview: requests,
      posToApprove: open.filter((o) => o.status === 'SUBMITTED').length,
      openPos: open.length,
      openPoValueCents: open.reduce((s, o) => s + o.totalCents, 0),
      lateDeliveries: open.filter((o) => o.isLate).length,
      exceptions: exceptions.length,
    },
    payables: {
      outstandingCents: bills.reduce((s, b) => s + b.balanceCents, 0),
      overdueCents: bills.filter((b) => b.isOverdue).reduce((s, b) => s + b.balanceCents, 0),
      overdueCount: bills.filter((b) => b.isOverdue).length,
      dueSoonCents: bills.filter((b) => !b.isOverdue && b.dueDate <= addDays(today, UPCOMING_DAYS)).reduce((s, b) => s + b.balanceCents, 0),
    },
    exceptions: exceptions.map((b) => ({
      id: b.id, billNumber: b.billNumber, vendor: { id: b.vendor.id, name: b.vendor.name }, issueDate: toIsoDay(b.issueDate), amountCents: b.amountCents,
      issues: b.matchIssues.map((i) => ({ type: i.type, message: i.message })),
    })),
    deliveries: open.filter((o) => ['ORDERED', 'PARTIALLY_RECEIVED'].includes(o.status)),
    upcomingPayments: bills.filter((b) => b.dueDate <= addDays(today, UPCOMING_DAYS)).slice(0, 10),
    spend: {
      from: yearAgo,
      to: today,
      totalCents: byVendor.reduce((s, v) => s + v.cents, 0),
      byVendor: [...top.map(({ id, name, cents }) => ({ id, name, cents })), ...(other ? [{ id: 'other', name: 'All other vendors', cents: other }] : [])],
    },
    concentration: supplier,
  };
}

export async function vendorPerformance(companyId: string, today: string) {
  const yearAgo = addDays(today, -364);
  const [vendors, spend12, spendAll] = await Promise.all([
    prisma.vendor.findMany({
      where: { companyId },
      include: {
        purchaseOrders: { where: { status: { not: 'CANCELLED' } }, include: { receipts: { orderBy: { receivedOn: 'asc' } } } },
        bills: { where: { status: { not: 'VOID' } }, select: { id: true, matchIssues: { select: { type: true, resolution: true } } } },
        contracts: true,
      },
      orderBy: { vendorNumber: 'asc' },
    }),
    spendByVendor(companyId, yearAgo, today),
    spendByVendor(companyId, '2000-01-01', today),
  ]);
  const total12 = [...spend12.values()].reduce((s, v) => s + v, 0);
  const supplierSpend = vendors.filter((v) => SUPPLIER_CATEGORIES.includes(v.category)).reduce((s, v) => s + (spend12.get(v.id) ?? 0), 0);

  const rows = vendors.map((v) => {
    const delivered = v.purchaseOrders.filter((p) => p.receipts.length);
    const late = delivered.filter((p) => toIsoDay(p.receipts[0]!.receivedOn) > toIsoDay(p.expectedDate));
    const overdueNow = v.purchaseOrders.filter((p) => ['ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status) && toIsoDay(p.expectedDate) < today && !p.receipts.length);
    const leadDays = delivered.map((p) => daysBetween(toIsoDay(p.orderDate), toIsoDay(p.receipts[0]!.receivedOn)));
    const issues = v.bills.flatMap((b) => b.matchIssues);
    const byType = issues.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.type]: (acc[i.type] ?? 0) + 1 }), {});
    const nextEnd = v.contracts
      .filter((c) => c.endDate && toIsoDay(c.endDate) >= today)
      .map((c) => toIsoDay(c.endDate!))
      .sort()[0] ?? null;
    const s12 = spend12.get(v.id) ?? 0;
    return {
      id: v.id,
      vendorNumber: v.vendorNumber,
      name: v.name,
      category: v.category,
      status: v.status,
      requiresPo: v.requiresPo,
      spendLifetimeCents: spendAll.get(v.id) ?? 0,
      spend12mCents: s12,
      sharePct: total12 ? Math.round((s12 / total12) * 1000) / 10 : 0,
      supplierSharePct: SUPPLIER_CATEGORIES.includes(v.category) && supplierSpend ? Math.round((s12 / supplierSpend) * 1000) / 10 : null,
      purchaseOrders: v.purchaseOrders.length,
      deliveries: delivered.length,
      avgLeadDays: leadDays.length ? Math.round((leadDays.reduce((s, d) => s + d, 0) / leadDays.length) * 10) / 10 : null,
      lateDeliveries: late.length + overdueNow.length,
      onTimePct: delivered.length ? Math.round(((delivered.length - late.length) / delivered.length) * 100) : null,
      discrepancies: issues.length,
      openDiscrepancies: issues.filter((i) => i.resolution === 'OPEN').length,
      discrepanciesByType: byType,
      contractStatus: v.contractStatus,
      contractEndDate: nextEnd,
      contractDaysLeft: nextEnd ? daysBetween(today, nextEnd) : null,
    };
  });
  return { businessDate: today, from: yearAgo, rows: rows.sort((a, b) => b.spend12mCents - a.spend12mCents) };
}

export async function paymentsSummary(companyId: string, today: string) {
  const [open, payments] = await Promise.all([
    prisma.vendorBill.findMany({ where: { companyId, status: { in: OPEN_BILL_STATUSES } }, include: { vendor: true }, orderBy: { dueDate: 'asc' } }),
    prisma.vendorPayment.findMany({
      where: { bill: { companyId } },
      include: { bill: { include: { vendor: true } }, entry: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 80,
    }),
  ]);
  const bills = open.map((b) => billView(b, today));
  const soon = addDays(today, UPCOMING_DAYS);
  return {
    businessDate: today,
    outstanding: bills,
    overdue: bills.filter((b) => b.isOverdue),
    upcoming: bills.filter((b) => !b.isOverdue && b.dueDate <= soon),
    totals: {
      outstandingCents: bills.reduce((s, b) => s + b.balanceCents, 0),
      overdueCents: bills.filter((b) => b.isOverdue).reduce((s, b) => s + b.balanceCents, 0),
      upcomingCents: bills.filter((b) => !b.isOverdue && b.dueDate <= soon).reduce((s, b) => s + b.balanceCents, 0),
    },
    history: payments.map((p) => ({
      id: p.id, date: toIsoDay(p.date), amountCents: p.amountCents, method: p.method, reference: p.reference,
      bill: { id: p.billId, billNumber: p.bill.billNumber }, vendor: { id: p.bill.vendor.id, name: p.bill.vendor.name, paymentTerms: p.bill.vendor.paymentTerms },
      entry: { id: p.entryId, number: formatEntryNumber(p.entry.entryNumber) },
    })),
  };
}

/** Pays the full open balance of each selected invoice; each payment posts its own journal entry. */
export async function batchPay(ctx: AccountingContext, input: { date: string; method: 'ACH' | 'CHECK' | 'CARD' | 'CASH'; billIds: string[] }) {
  const bills = await prisma.vendorBill.findMany({ where: { companyId: ctx.companyId, id: { in: input.billIds } } });
  if (bills.length !== new Set(input.billIds).size) throw AppError.badRequest('One or more invoices were not found');
  const blocked = bills.filter((b) => !OPEN_BILL_STATUSES.includes(b.status));
  if (blocked.length) throw conflict(`Only approved, unpaid invoices can be paid: ${blocked.map((b) => b.billNumber).join(', ')}`);
  if (input.date > ctx.businessDate) throw AppError.badRequest('Payment date cannot be in the future');
  const paid = [];
  for (const b of bills) {
    await payBill(ctx, b.id, { date: input.date, amountCents: b.amountCents - b.paidCents, method: input.method, reference: `Batch ${input.date}` });
    paid.push({ id: b.id, billNumber: b.billNumber, amountCents: b.amountCents - b.paidCents });
  }
  return { paid, totalCents: paid.reduce((s, p) => s + p.amountCents, 0) };
}
