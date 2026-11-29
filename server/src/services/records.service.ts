import type { RecordField, RecordPreview, RecordType } from '@ember/shared';
import { prisma } from '../database/client';
import { AppError } from '../utils/AppError';
import { monthLabel, toIsoDay } from '../utils/dates';
import { getCurrentCompanyId } from './company.service';

const text = (label: string, value: string | null | undefined, href?: string): RecordField => ({ label, value: value ?? null, kind: 'text', href });
const money = (label: string, value: number | null | undefined): RecordField => ({ label, value: value ?? null, kind: 'money' });
const date = (label: string, value: Date | null | undefined): RecordField => ({ label, value: value ? toIsoDay(value) : null, kind: 'date' });
const num = (label: string, value: number | null | undefined): RecordField => ({ label, value: value ?? null, kind: 'number' });
const humanize = (s: string) => s.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

type Loader = (id: string, companyId: string) => Promise<Omit<RecordPreview, 'type' | 'id'> | null>;

/**
 * Lightweight read-only previews so links from the dashboard, search and
 * notifications resolve to real records before each module has full pages.
 */
const loaders: Record<RecordType, Loader> = {
  async bill(id, companyId) {
    const b = await prisma.vendorBill.findFirst({ where: { id, companyId }, include: { vendor: true, expenseAccount: true } });
    if (!b) return null;
    return {
      title: `${b.vendor.name} – ${b.billNumber}`, subtitle: b.description, status: b.status,
      fields: [
        text('Vendor', b.vendor.name, `/vendors/${b.vendorId}`), money('Amount', b.amountCents), money('Paid', b.paidCents),
        date('Issued', b.issueDate), date('Due', b.dueDate), date('Paid on', b.paidOn),
        text('Expense account', `${b.expenseAccount.code} ${b.expenseAccount.name}`), text('Terms', humanize(b.vendor.paymentTerms)),
      ],
      related: [{ label: 'Vendor record', href: `/vendors/${b.vendorId}` }],
    };
  },
  async invoice(id, companyId) {
    const i = await prisma.customerInvoice.findFirst({ where: { id, companyId }, include: { customer: true } });
    if (!i) return null;
    return {
      title: `${i.customer.name} – ${i.invoiceNumber}`, subtitle: i.description, status: i.status,
      fields: [
        text('Customer', i.customer.name), text('Contact', i.customer.contactName), money('Subtotal', i.subtotalCents),
        money('Sales tax', i.taxCents), money('Total', i.totalCents), money('Paid', i.paidCents),
        date('Issued', i.issueDate), date('Due', i.dueDate), date('Paid on', i.paidOn),
      ],
      related: [],
    };
  },
  async loan(id, companyId) {
    const l = await prisma.loan.findFirst({
      where: { id, companyId },
      include: { payments: { orderBy: { number: 'asc' } } },
    });
    if (!l) return null;
    const paid = l.payments.filter((p) => p.paidOn);
    const next = l.payments.find((p) => !p.paidOn);
    return {
      title: l.lender, subtitle: `${humanize(l.type)} · ${l.accountNumber ?? ''}`, status: l.status,
      fields: [
        money('Principal', l.principalCents), { label: 'Rate', value: `${(l.rateBps / 100).toFixed(2)}%`, kind: 'text' },
        num('Term (months)', l.termMonths), money('Monthly payment', l.paymentCents),
        money('Balance', paid.at(-1)?.balanceAfterCents ?? l.principalCents), num('Payments made', paid.length),
        date('Next payment', next?.dueDate), date('Funded', l.fundedOn), text('Collateral', l.collateral),
      ],
      related: [],
    };
  },
  async period(id, companyId) {
    const p = await prisma.accountingPeriod.findFirst({ where: { id, companyId } });
    if (!p) return null;
    return {
      title: `${monthLabel(p.month)} accounting period`, subtitle: p.notes ?? 'Monthly close', status: p.status,
      fields: [text('Period', p.month), date('Closed', p.closedOn), date('Reviewed', p.reviewedOn)],
      related: [{ label: 'Dashboard for this month', href: `/?month=${p.month}` }],
    };
  },
  async employee(id, companyId) {
    const e = await prisma.employee.findFirst({ where: { id, companyId }, include: { department: true } });
    if (!e) return null;
    const rate = e.payRateCents / 100;
    const pay =
      e.payType === 'HOURLY' ? `$${rate.toFixed(2)}/hr`
      : e.payType === 'SALARY' ? `$${rate.toLocaleString('en-US')}/yr`
      : 'Owner distributions';
    return {
      title: `${e.preferredName ?? e.firstName} ${e.lastName}`, subtitle: `${e.employeeNumber} · ${e.jobTitle}`, status: e.status,
      fields: [
        text('Department', e.department?.name), text('Employment', humanize(e.employmentType)), text('Pay', pay),
        date('Hire date', e.hireDate), date('Last review', e.lastReviewOn), date('Next review', e.nextReviewOn),
        text('Email', e.email), text('Phone', e.phone),
      ],
      related: [],
    };
  },
  async vendor(id, companyId) {
    const v = await prisma.vendor.findFirst({ where: { id, companyId }, include: { _count: { select: { bills: true } } } });
    if (!v) return null;
    const open = await prisma.vendorBill.aggregate({ where: { vendorId: id, status: { in: ['OPEN', 'PARTIAL'] } }, _sum: { amountCents: true, paidCents: true } });
    return {
      title: v.name, subtitle: humanize(v.category), status: v.contractStatus === 'NONE' ? v.status : v.contractStatus,
      fields: [
        text('Contact', v.contactName), text('Email', v.email), text('Phone', v.phone), text('Terms', humanize(v.paymentTerms)),
        text('Account #', v.accountNumber), date('Contract start', v.contractStartDate), date('Contract end', v.contractEndDate),
        num('Bills on file', v._count.bills), money('Open balance', (open._sum.amountCents ?? 0) - (open._sum.paidCents ?? 0)), text('Notes', v.notes),
      ],
      related: [],
    };
  },
  async asset(id, companyId) {
    const a = await prisma.asset.findFirst({ where: { id, companyId }, include: { vendor: true, loan: true } });
    if (!a) return null;
    return {
      title: a.name, subtitle: `${a.assetTag}${a.make ? ` · ${a.make} ${a.model ?? ''}` : ''}`, status: a.status,
      fields: [
        text('Location', a.location), text('Condition', humanize(a.condition)), money('Cost', a.costCents),
        num('Useful life (months)', a.usefulLifeMonths), date('Purchased', a.purchaseDate), date('Warranty until', a.warrantyExpiresOn),
        text('Serial #', a.serialNumber), text('Supplier', a.vendor?.name), text('Financed by', a.loan?.lender), text('Notes', a.notes),
      ],
      related: a.loanId ? [{ label: 'Financing', href: `/finance/loans/${a.loanId}` }] : [],
    };
  },
  async maintenance(id, companyId) {
    const m = await prisma.maintenanceTask.findFirst({ where: { id, companyId }, include: { asset: true, vendor: true } });
    if (!m) return null;
    return {
      title: m.title, subtitle: m.asset ? `${m.asset.assetTag} ${m.asset.name}` : 'Facility', status: m.status,
      fields: [
        text('Priority', humanize(m.priority)), date('Due', m.dueDate), date('Completed', m.completedOn),
        money('Cost', m.costCents), text('Recurrence', m.recurrence ? humanize(m.recurrence) : null),
        text('Service vendor', m.vendor?.name), text('Notes', m.description),
      ],
      related: m.assetId ? [{ label: 'Asset record', href: `/inventory/assets/${m.assetId}` }] : [],
    };
  },
  async compliance(id, companyId) {
    const c = await prisma.complianceItem.findFirst({ where: { id, companyId }, include: { document: true } });
    if (!c) return null;
    return {
      title: c.title, subtitle: c.authority, status: c.status,
      fields: [
        text('Category', humanize(c.category)), date('Due', c.dueDate), date('Completed', c.completedOn),
        text('Recurrence', c.recurrence ? humanize(c.recurrence) : null), text('Notes', c.description),
      ],
      related: c.documentId ? [{ label: c.document!.title, href: `/documents/${c.documentId}` }] : [],
    };
  },
  async document(id, companyId) {
    const d = await prisma.document.findFirst({ where: { id, companyId }, include: { vendor: true, employee: true } });
    if (!d) return null;
    return {
      title: d.title, subtitle: d.fileName, status: d.status,
      fields: [
        text('Category', humanize(d.category)), date('Issued', d.issuedAt), date('Expires', d.expiresAt),
        text('Vendor', d.vendor?.name), text('Employee', d.employee ? `${d.employee.firstName} ${d.employee.lastName}` : null),
        num('Size (KB)', Math.round(d.sizeBytes / 1024)), text('Description', d.description),
      ],
      related: d.vendorId ? [{ label: 'Vendor record', href: `/vendors/${d.vendorId}` }] : [],
    };
  },
};

export async function getRecordPreview(type: RecordType, id: string): Promise<RecordPreview> {
  const companyId = await getCurrentCompanyId();
  const preview = await loaders[type](id, companyId);
  if (!preview) throw AppError.notFound(`No ${type} with id ${id}`);
  return { type, id, ...preview };
}
