import type { ActionItem, ActionSeverity } from '@ember/shared';
import { ACTION_SEVERITIES } from '@ember/shared';
import { prisma } from '../database/client';
import { addDays, daysBetween, fromIsoDay, monthLabel, toIsoDay } from '../utils/dates';
import { activeBudgetFor, budgetVsActual } from './accounting/budgets';
import { getBusinessDate } from './businessDate.service';
import { getCurrentCompanyId } from './company.service';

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

  const [bills, invoices, contracts, compliance, maintenance, reviews, periods, loanPayments] = await Promise.all([
    prisma.vendorBill.findMany({ where: { companyId, status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { lt: at(0) } }, include: { vendor: true } }),
    prisma.customerInvoice.findMany({ where: { companyId, status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { lt: at(0) } }, include: { customer: true } }),
    prisma.vendor.findMany({ where: { companyId, status: 'ACTIVE', contractEndDate: { gte: at(0), lte: at(60) } } }),
    prisma.complianceItem.findMany({ where: { companyId, status: 'UPCOMING', dueDate: { lte: at(30) }, category: { not: 'INSURANCE' } } }),
    prisma.maintenanceTask.findMany({ where: { companyId, status: { in: ['OPEN', 'SCHEDULED'] }, dueDate: { lte: at(7) } }, include: { asset: true } }),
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

  for (const v of contracts) {
    const days = daysTo(v.contractEndDate!);
    const isInsurance = v.category === 'INSURANCE';
    items.push({
      id: `contract:${v.id}`, category: 'contracts', severity: days <= 45 ? 'high' : 'medium',
      title: isInsurance ? `Insurance renewal: ${v.name}` : `Contract ending: ${v.name}`,
      detail: `${isInsurance ? 'Policy' : 'Agreement'} expires ${toIsoDay(v.contractEndDate!)} · ${dueText(days)}`,
      dueDate: toIsoDay(v.contractEndDate!), daysUntilDue: days, amountCents: null, link: `/vendors/${v.id}`,
    });
  }

  for (const c of compliance) {
    const days = daysTo(c.dueDate);
    items.push({
      id: `compliance:${c.id}`, category: 'compliance',
      severity: days < 0 ? 'critical' : days <= 7 ? 'high' : 'medium',
      title: c.title, detail: `${c.authority} · ${dueText(days)}`,
      dueDate: toIsoDay(c.dueDate), daysUntilDue: days, amountCents: null, link: `/legal/compliance/${c.id}`,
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
      dueDate: toIsoDay(m.dueDate), daysUntilDue: days, amountCents: null, link: `/inventory/maintenance/${m.id}`,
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

  items.push(...(await budgetOverruns(companyId)), ...(await bankItems(companyId)));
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
