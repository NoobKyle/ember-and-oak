import type { ActionItem, ActionSeverity } from '@ember/shared';
import { ACTION_SEVERITIES } from '@ember/shared';
import { prisma } from '../database/client';
import { addDays, daysBetween, fromIsoDay, monthLabel, toIsoDay } from '../utils/dates';
import { activeBudgetFor, budgetVsActual } from './accounting/budgets';
import { getBusinessDate } from './businessDate.service';
import { getCurrentCompanyId } from './company.service';
import { inventoryAlerts } from './inventory/alerts';
import { complianceCalendar } from './compliance/calendar';
import { equipmentStatus } from './operations/checklists';
import { MAINTENANCE_OPEN_STATUSES } from '@ember/shared';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function dueText(days: number): string {
  if (days < 0) return `${plural(-days, 'day')} overdue`;
  if (days === 0) return 'due today';
  return `due in ${plural(days, 'day')}`;
}

/** Orders by severity, then soonest (most overdue) due date, then title. */
export function sortActionItems(items: ActionItem[]): ActionItem[] {
  const rank = (s: ActionSeverity) => ACTION_SEVERITIES.indexOf(s);
  return [...items].sort(
    (a, b) =>
      rank(a.severity) - rank(b.severity) ||
      (a.daysUntilDue ?? Number.MAX_SAFE_INTEGER) - (b.daysUntilDue ?? Number.MAX_SAFE_INTEGER) ||
      a.title.localeCompare(b.title),
  );
}

/**
 * Rule engine for the owner's action list. Each rule turns live records into
 * prioritized items that link to the record needing attention.
 */
export async function getActionItems(): Promise<ActionItem[]> {
  const companyId = await getCurrentCompanyId();
  const today = await getBusinessDate(companyId);
  const at = (days: number) => fromIsoDay(addDays(today, days));
  const daysTo = (d: Date) => daysBetween(today, toIsoDay(d));

  const [bills, invoices, calendar, maintenance, reviews, periods, loanPayments] = await Promise.all([
    prisma.vendorBill.findMany({ where: { companyId, status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { lt: at(0) } }, include: { vendor: true } }),
    prisma.customerInvoice.findMany({ where: { companyId, status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { lt: at(0) } }, include: { customer: true } }),
    complianceCalendar(prisma, companyId, today, { from: addDays(today, -365), to: addDays(today, 90) }),
    prisma.maintenanceTask.findMany({ where: { companyId, status: { in: [...MAINTENANCE_OPEN_STATUSES] }, dueDate: { lte: at(7) } }, include: { asset: true } }),
    prisma.employee.findMany({ where: { companyId, status: 'ACTIVE', nextReviewOn: { lte: at(14) } } }),
    prisma.accountingPeriod.findMany({ where: { companyId, status: 'CLOSED' } }),
    prisma.loanPayment.findMany({ where: { status: 'SCHEDULED', dueDate: { gte: at(0), lte: at(14) }, loan: { companyId } }, include: { loan: true } }),
  ]);

  const items: ActionItem[] = [];

  for (const b of bills) {
    const days = daysTo(b.dueDate);
    const owed = b.amountCents - b.paidCents;
    items.push({
      id: `bill:${b.id}`, category: 'payables', severity: days < -21 ? 'critical' : 'high',
      title: `Overdue invoice from ${b.vendor.name}`,
      detail: `${b.billNumber} · ${b.description} · ${dueText(days)}`,
      dueDate: toIsoDay(b.dueDate), daysUntilDue: days, amountCents: owed, link: `/finance/payables/${b.id}`,
    });
  }

  for (const i of invoices) {
    const days = daysTo(i.dueDate);
    items.push({
      id: `invoice:${i.id}`, category: 'receivables', severity: days < -21 ? 'critical' : 'high',
      title: `${i.customer.name} has not paid ${i.invoiceNumber}`,
      detail: `${i.description} · ${dueText(days)}`,
      dueDate: toIsoDay(i.dueDate), daysUntilDue: days, amountCents: i.totalCents - i.paidCents,
      link: `/finance/receivables/${i.id}`,
    });
  }

  // Filings, renewals, contract deadlines and inspection follow-ups all come from the compliance calendar.
  // Equipment inspections and SOP reviews are listed under maintenance and operations instead.
  for (const e of calendar) {
    if (e.done || e.stage === 'NONE' || e.source === 'MAINTENANCE' || e.source === 'SOP_REVIEW') continue;
    const isContract = e.source === 'CONTRACT' || e.source === 'INSURANCE';
    const severity: ActionSeverity =
      e.stage === 'OVERDUE' ? 'critical' : e.stage === 'DUE_TODAY' || e.stage === 'DUE_SOON' ? 'high' : 'medium';
    items.push({
      id: e.source === 'FILING' ? `compliance:${e.sourceId}` : `${e.source.toLowerCase()}:${e.id.split(':').slice(1).join(':')}`,
      category: isContract ? 'contracts' : 'compliance', severity,
      title: e.title, detail: `${e.authority ? `${e.authority} · ` : ''}${dueText(e.daysUntil)}`,
      dueDate: e.dueDate, daysUntilDue: e.daysUntil, amountCents: null, link: e.link,
    });
  }

  for (const m of maintenance) {
    const days = daysTo(m.dueDate);
    const overdue = days < 0;
    items.push({
      id: `maintenance:${m.id}`, category: 'maintenance',
      severity: overdue ? (m.priority === 'HIGH' ? 'high' : 'medium') : m.priority === 'HIGH' ? 'medium' : 'low',
      title: overdue ? `Maintenance overdue: ${m.title}` : m.title,
      detail: `${m.asset ? `${m.asset.assetTag} ${m.asset.name} · ` : ''}${dueText(days)}`,
      dueDate: toIsoDay(m.dueDate), daysUntilDue: days, amountCents: null, link: `/operations/maintenance/${m.id}`,
    });
  }

  for (const e of reviews) {
    const days = daysTo(e.nextReviewOn!);
    items.push({
      id: `review:${e.id}`, category: 'people', severity: days < 0 ? 'medium' : 'low',
      title: `Performance review: ${e.preferredName ?? e.firstName} ${e.lastName}`,
      detail: `${e.jobTitle} · ${e.lastReviewOn ? 'follow-up review' : 'first annual review'} ${dueText(days)}`,
      dueDate: toIsoDay(e.nextReviewOn!), daysUntilDue: days, amountCents: null, link: `/employees/${e.id}`,
    });
  }

  for (const p of periods) {
    items.push({
      id: `period:${p.id}`, category: 'finance', severity: 'medium',
      title: `Review ${monthLabel(p.month)} financial statements`,
      detail: `Closed by bookkeeper${p.closedOn ? ` on ${toIsoDay(p.closedOn)}` : ''} · awaiting owner sign-off`,
      dueDate: null, daysUntilDue: null, amountCents: null, link: `/finance/periods/${p.month}`,
    });
  }

  for (const lp of loanPayments) {
    const days = daysTo(lp.dueDate);
    items.push({
      id: `loan:${lp.id}`, category: 'finance', severity: 'low',
      title: `Loan payment: ${lp.loan.lender}`,
      detail: `Payment ${lp.number} of ${lp.loan.termMonths} · ${dueText(days)}`,
      dueDate: toIsoDay(lp.dueDate), daysUntilDue: days, amountCents: lp.paymentCents, link: `/finance/loans/${lp.loan.id}`,
    });
  }

  items.push(...(await budgetOverruns(companyId)), ...(await bankItems(companyId)), ...(await hrItems(companyId, today)), ...(await procurementItems(companyId, today)), ...(await inventoryActionItems(companyId, today)), ...(await operationsActionItems(companyId, today)));
  return sortActionItems(items);
}

/** Expense accounts more than 10% (and $100) over their limit in the latest closed month. */
async function budgetOverruns(companyId: string): Promise<ActionItem[]> {
  const latest = await prisma.accountingPeriod.findFirst({ where: { companyId, status: { not: 'OPEN' } }, orderBy: { month: 'desc' } });
  if (!latest) return [];
  const budget = await activeBudgetFor(companyId, Number(latest.month.slice(0, 4)));
  if (!budget) return [];
  const report = await budgetVsActual(companyId, budget.id, { fromMonth: latest.month, toMonth: latest.month });
  return report.expenses
    .filter((r) => !r.favorable && r.varianceCents >= 100_00 && r.budgetCents > 0 && r.varianceCents * 10 >= r.budgetCents)
    .map((r) => ({
      id: `budget:${r.accountId}:${latest.month}`,
      category: 'finance' as const,
      severity: 'medium' as const,
      title: `Over budget: ${r.name}`,
      detail: `${monthLabel(latest.month)} spend exceeded the limit by ${Math.round((r.varianceCents * 100) / r.budgetCents)}%`,
      dueDate: null,
      daysUntilDue: null,
      amountCents: r.varianceCents,
      link: `/finance/budgets/${budget.id}?month=${latest.month}`,
    }));
}

/** Unmatched bank lines on an in-progress reconciliation. */
async function bankItems(companyId: string): Promise<ActionItem[]> {
  const recs = await prisma.bankReconciliation.findMany({ where: { companyId, status: 'IN_PROGRESS' }, include: { cashAccount: true } });
  const out: ActionItem[] = [];
  for (const r of recs) {
    const unmatched = await prisma.bankTransaction.count({ where: { cashAccountId: r.cashAccountId, status: 'UNMATCHED', date: { lte: r.statementDate } } });
    if (unmatched === 0) continue;
    out.push({
      id: `bank:${r.id}`, category: 'finance', severity: 'medium',
      title: `Bank reconciliation: ${unmatched} unmatched transaction${unmatched === 1 ? '' : 's'}`,
      detail: `${r.cashAccount.name} statement through ${toIsoDay(r.statementDate)} · record or match before completing`,
      dueDate: null, daysUntilDue: null, amountCents: null, link: `/finance/banking/reconciliations/${r.id}`,
    });
  }
  return out;
}

/** Pending HR approvals and incomplete onboarding. */
async function hrItems(companyId: string, today: string): Promise<ActionItem[]> {
  const [leave, pendingTime, onboarding] = await Promise.all([
    prisma.leaveRequest.findMany({ where: { companyId, status: 'PENDING' }, include: { employee: true }, orderBy: { startDate: 'asc' } }),
    prisma.timeEntry.count({ where: { companyId, status: 'PENDING' } }),
    prisma.employee.findMany({ where: { companyId, status: 'ONBOARDING' } }),
  ]);
  const out: ActionItem[] = leave.map((l) => {
    const start = toIsoDay(l.startDate);
    const days = daysBetween(today, start);
    return {
      id: `leave:${l.id}`, category: 'people', severity: days <= 7 ? 'high' : 'medium',
      title: `Time-off request: ${l.employee.preferredName ?? l.employee.firstName} ${l.employee.lastName}`,
      detail: `${l.type.toLowerCase()} · ${start}${toIsoDay(l.endDate) !== start ? ` to ${toIsoDay(l.endDate)}` : ''} · ${l.hours} h · awaiting decision`,
      dueDate: start, daysUntilDue: days, amountCents: null, link: '/employees/time-off',
    };
  });
  if (pendingTime > 0) {
    out.push({
      id: 'timesheets:pending', category: 'people', severity: 'medium',
      title: `${pendingTime} timesheet entr${pendingTime === 1 ? 'y' : 'ies'} awaiting approval`,
      detail: 'Approve before running payroll; only approved time is paid', dueDate: null, daysUntilDue: null, amountCents: null, link: '/employees/timesheets',
    });
  }
  for (const e of onboarding) {
    const start = toIsoDay(e.hireDate);
    const days = daysBetween(today, start);
    out.push({
      id: `onboarding:${e.id}`, category: 'people', severity: days <= 7 ? 'high' : 'medium',
      title: `Finish onboarding: ${e.firstName} ${e.lastName}`,
      detail: `${e.jobTitle} · starts ${start}`, dueDate: start, daysUntilDue: days, amountCents: null, link: `/employees/${e.id}/onboarding`,
    });
  }
  return out;
}

async function procurementItems(companyId: string, today: string): Promise<ActionItem[]> {
  const [exceptions, toApprove, requests, late] = await Promise.all([
    prisma.vendorBill.findMany({ where: { companyId, status: 'DRAFT', matchStatus: 'EXCEPTION' }, include: { vendor: true, matchIssues: { where: { resolution: 'OPEN' } } } }),
    prisma.purchaseOrder.findMany({ where: { companyId, status: 'SUBMITTED' }, include: { vendor: true } }),
    prisma.purchaseRequest.findMany({ where: { companyId, status: 'SUBMITTED' }, include: { requestedBy: true } }),
    prisma.purchaseOrder.findMany({ where: { companyId, status: { in: ['ORDERED', 'PARTIALLY_RECEIVED'] }, expectedDate: { lt: fromIsoDay(today) } }, include: { vendor: true } }),
  ]);
  const label: Record<string, string> = { PRICE: 'price', QUANTITY: 'quantity', DUPLICATE: 'possible duplicate', MISSING_PO: 'no PO' };
  const out: ActionItem[] = exceptions.map((b) => ({
    id: `match:${b.id}`, category: 'procurement', severity: 'high',
    title: `Invoice on hold: ${b.vendor.name} ${b.billNumber}`,
    detail: `Three-way match: ${[...new Set(b.matchIssues.map((i) => label[i.type] ?? i.type))].join(', ')} · not approved until reviewed`,
    dueDate: toIsoDay(b.dueDate), daysUntilDue: daysBetween(today, toIsoDay(b.dueDate)), amountCents: b.amountCents, link: `/vendors/invoices/${b.id}`,
  }));
  for (const po of toApprove) {
    out.push({
      id: `po:${po.id}`, category: 'procurement', severity: 'medium', title: `Approve purchase order ${po.poNumber}`,
      detail: `${po.vendor.name} · expected ${toIsoDay(po.expectedDate)}`, dueDate: toIsoDay(po.expectedDate),
      daysUntilDue: daysBetween(today, toIsoDay(po.expectedDate)), amountCents: po.totalCents, link: `/vendors/orders/${po.id}`,
    });
  }
  for (const r of requests) {
    const needed = r.neededBy ? toIsoDay(r.neededBy) : null;
    const days = needed ? daysBetween(today, needed) : null;
    out.push({
      id: `request:${r.id}`, category: 'procurement', severity: days !== null && days <= 3 ? 'medium' : 'low',
      title: `Review purchase request ${r.requestNumber}`, detail: `From ${r.requestedBy.firstName} ${r.requestedBy.lastName}${needed ? ` · needed by ${needed}` : ''}`,
      dueDate: needed, daysUntilDue: days, amountCents: null, link: '/vendors/requests',
    });
  }
  for (const po of late) {
    const expected = toIsoDay(po.expectedDate);
    out.push({
      id: `delivery:${po.id}`, category: 'procurement', severity: 'high',
      title: `Late delivery: ${po.vendor.name} ${po.poNumber}`,
      detail: `${po.status === 'PARTIALLY_RECEIVED' ? 'Partially received' : 'Not received'} · expected ${expected}`,
      dueDate: expected, daysUntilDue: daysBetween(today, expected), amountCents: po.totalCents, link: `/vendors/orders/${po.id}`,
    });
  }
  return out;
}

/** Stock alerts worth the owner's attention, plus equipment warranties about to lapse. */
async function inventoryActionItems(companyId: string, today: string): Promise<ActionItem[]> {
  const [alerts, warranties] = await Promise.all([
    inventoryAlerts(prisma, companyId, today),
    prisma.asset.findMany({ where: { companyId, status: { in: ['IN_SERVICE', 'UNDER_REPAIR'] }, warrantyExpiresOn: { gte: fromIsoDay(today), lte: fromIsoDay(addDays(today, 60)) } } }),
  ]);
  const out: ActionItem[] = alerts
    .filter((a) => a.type !== 'LOW_STOCK')
    .map((a) => ({
      id: `inventory:${a.id}`, category: 'inventory' as const,
      severity: a.type === 'EXPIRED' || (a.type === 'REORDER' && a.severity === 'high') ? ('high' as const) : a.type === 'UNUSUAL_CONSUMPTION' ? ('low' as const) : ('medium' as const),
      title: a.title, detail: a.detail, dueDate: null, daysUntilDue: null,
      amountCents: a.valueCents === null ? null : Math.abs(a.valueCents),
      link: a.type === 'DISCREPANCY' || a.type === 'REORDER' ? '/inventory/alerts' : `/inventory/items/${a.item.id}`,
    }));
  for (const asset of warranties) {
    const end = toIsoDay(asset.warrantyExpiresOn!);
    const days = daysBetween(today, end);
    out.push({
      id: `warranty:${asset.id}`, category: 'maintenance', severity: 'medium',
      title: `Warranty ending: ${asset.assetTag} ${asset.name}`,
      detail: `Coverage ends ${end} · ${dueText(days)}. File any claims before then.`,
      dueDate: end, daysUntilDue: days, amountCents: null, link: `/inventory/assets/${asset.id}`,
    });
  }
  return out;
}

/** Operations: overdue tasks, missed checklists, temperature exceptions, serious incidents, SOP reviews. */
export async function operationsActionItems(companyId: string, today: string): Promise<ActionItem[]> {
  const t = fromIsoDay(today);
  const [tasks, missed, equipment, incidents, sops, resolved] = await Promise.all([
    prisma.opsTask.findMany({ where: { companyId, status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lt: t } } }),
    prisma.checklistRun.findMany({ where: { companyId, status: 'MISSED', date: { gte: fromIsoDay(addDays(today, -3)) } }, include: { template: true } }),
    equipmentStatus(companyId, today),
    prisma.incident.findMany({ where: { companyId, status: { not: 'CLOSED' }, severity: { in: ['HIGH', 'CRITICAL'] } } }),
    prisma.sop.findMany({ where: { companyId, status: 'APPROVED', nextReviewOn: { lt: fromIsoDay(addDays(today, 14)) } } }),
    prisma.maintenanceTask.findMany({ where: { companyId, status: 'RESOLVED' } }),
  ]);
  const items: ActionItem[] = [];
  for (const x of tasks) {
    const days = daysBetween(today, toIsoDay(x.dueDate));
    items.push({
      id: `task:${x.id}`, category: 'operations', severity: x.priority === 'HIGH' ? 'high' : 'medium',
      title: `Task overdue: ${x.title}`, detail: `${x.number} · ${dueText(days)}`,
      dueDate: toIsoDay(x.dueDate), daysUntilDue: days, amountCents: null, link: `/operations/tasks?task=${x.id}`,
    });
  }
  for (const r of missed) {
    const d = toIsoDay(r.date);
    items.push({
      id: `checklist:${r.id}`, category: 'operations', severity: 'medium', title: `Missed checklist: ${r.template.name}`,
      detail: `${d} was not completed`, dueDate: d, daysUntilDue: daysBetween(today, d), amountCents: null, link: `/operations/checklists/${r.id}`,
    });
  }
  for (const e of equipment.filter((x) => x.outOfRange)) {
    items.push({
      id: `temperature:${e.asset.id}`, category: 'operations', severity: 'high', title: `Temperature out of range: ${e.asset.name}`,
      detail: `${e.asset.assetTag} read ${e.value}${e.unit ?? ''} on ${e.date} (limit ${e.min ?? '–'}–${e.max ?? '–'}${e.unit ?? ''})`,
      dueDate: e.date, daysUntilDue: 0, amountCents: null, link: `/inventory/assets/${e.asset.id}`,
    });
  }
  for (const i of incidents) {
    items.push({
      id: `incident:${i.id}`, category: 'operations', severity: i.severity === 'CRITICAL' ? 'critical' : 'high',
      title: `Open incident: ${i.title}`, detail: `${i.number} · ${i.severity.toLowerCase()} · ${i.status.toLowerCase().replace('_', ' ')}`,
      dueDate: i.followUpDue ? toIsoDay(i.followUpDue) : null, daysUntilDue: i.followUpDue ? daysBetween(today, toIsoDay(i.followUpDue)) : null,
      amountCents: null, link: `/operations/incidents/${i.id}`,
    });
  }
  for (const s of sops) {
    const d = toIsoDay(s.nextReviewOn!);
    const days = daysBetween(today, d);
    items.push({
      id: `sop:${s.id}`, category: 'operations', severity: days < 0 ? 'medium' : 'low', title: `SOP review ${days < 0 ? 'overdue' : 'due'}: ${s.title}`,
      detail: `${s.docNumber} · ${dueText(days)}`, dueDate: d, daysUntilDue: days, amountCents: null, link: `/operations/sops/${s.id}`,
    });
  }
  for (const m of resolved) {
    items.push({
      id: `maintenance-close:${m.id}`, category: 'maintenance', severity: 'low', title: `Confirm repair and close: ${m.title}`,
      detail: `${m.requestNumber ?? ''} resolved${m.resolvedOn ? ` ${toIsoDay(m.resolvedOn)}` : ''} · awaiting manager close-out`,
      dueDate: null, daysUntilDue: null, amountCents: null, link: `/operations/maintenance/${m.id}`,
    });
  }
  return items;
}
