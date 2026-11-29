import type { SearchGroup, SearchHit, SearchResults } from '@ember/shared';
import { prisma } from '../database/client';
import { toIsoDay } from '../utils/dates';
import { getCurrentCompanyId } from './company.service';

const LIMIT = 5;
const LABELS: Record<SearchGroup, string> = {
  employees: 'Employees',
  vendors: 'Vendors',
  assets: 'Assets',
  inventory: 'Inventory items',
  orders: 'Purchase orders',
  bills: 'Vendor bills',
  invoices: 'Customer invoices',
  compliance: 'Compliance',
  documents: 'Documents',
  sops: 'SOPs',
  incidents: 'Incidents',
  contracts: 'Contracts',
  legal: 'Legal & regulatory records',
};

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/** Searches across the main record types. SQLite LIKE is case-insensitive for ASCII. */
export async function search(q: string): Promise<SearchResults> {
  const companyId = await getCurrentCompanyId();
  const contains = { contains: q };

  const [employees, vendors, assets, stock, orders, bills, invoices, compliance, documents, sops, incidents, contracts, legal] = await Promise.all([
    prisma.employee.findMany({
      where: { companyId, OR: [{ firstName: contains }, { lastName: contains }, { preferredName: contains }, { employeeNumber: contains }, { jobTitle: contains }] },
      take: LIMIT, orderBy: { lastName: 'asc' },
    }),
    prisma.vendor.findMany({
      where: { companyId, OR: [{ name: contains }, { contactName: contains }, { category: contains }, { accountNumber: contains }, { vendorNumber: contains }] },
      take: LIMIT, orderBy: { name: 'asc' },
    }),
    prisma.asset.findMany({
      where: { companyId, OR: [{ name: contains }, { assetTag: contains }, { make: contains }, { model: contains }, { serialNumber: contains }] },
      take: LIMIT, orderBy: { assetTag: 'asc' },
    }),
    prisma.inventoryItem.findMany({
      where: { companyId, OR: [{ sku: contains }, { name: contains }] },
      include: { vendor: true }, take: LIMIT, orderBy: { sku: 'asc' },
    }),
    prisma.purchaseOrder.findMany({
      where: { companyId, OR: [{ poNumber: contains }, { notes: contains }] },
      include: { vendor: true }, take: LIMIT, orderBy: { orderDate: 'desc' },
    }),
    prisma.vendorBill.findMany({
      where: { companyId, OR: [{ billNumber: contains }, { description: contains }] },
      include: { vendor: true }, take: LIMIT, orderBy: { issueDate: 'desc' },
    }),
    prisma.customerInvoice.findMany({
      where: { companyId, OR: [{ invoiceNumber: contains }, { customer: { name: contains } }] },
      include: { customer: true }, take: LIMIT, orderBy: { issueDate: 'desc' },
    }),
    prisma.complianceItem.findMany({
      where: { companyId, OR: [{ title: contains }, { authority: contains }] },
      take: LIMIT, orderBy: { dueDate: 'desc' },
    }),
    prisma.document.findMany({
      where: { companyId, OR: [{ title: contains }, { fileName: contains }] },
      take: LIMIT, orderBy: { issuedAt: 'desc' },
    }),
    prisma.sop.findMany({ where: { companyId, OR: [{ title: contains }, { docNumber: contains }] }, take: LIMIT, orderBy: { docNumber: 'asc' } }),
    prisma.incident.findMany({ where: { companyId, OR: [{ title: contains }, { number: contains }, { description: contains }] }, take: LIMIT, orderBy: { occurredAt: 'desc' } }),
    prisma.vendorContract.findMany({
      where: { companyId, OR: [{ title: contains }, { contractNumber: contains }, { counterparty: contains }, { vendor: { name: contains } }] },
      include: { vendor: true }, take: LIMIT, orderBy: { contractNumber: 'asc' },
    }),
    prisma.legalRecord.findMany({
      where: { companyId, status: { not: 'SUPERSEDED' }, OR: [{ title: contains }, { referenceNumber: contains }, { issuer: contains }] },
      take: LIMIT, orderBy: { title: 'asc' },
    }),
  ]);

  const hits: Record<SearchGroup, SearchHit[]> = {
    employees: employees.map((e) => ({
      id: e.id, group: 'employees', title: `${e.preferredName ?? e.firstName} ${e.lastName}`,
      subtitle: `${e.employeeNumber} · ${e.jobTitle}`, link: `/employees/${e.id}`,
    })),
    vendors: vendors.map((v) => ({
      id: v.id, group: 'vendors', title: v.name, subtitle: `${v.vendorNumber} · ${v.category.replaceAll('_', ' ').toLowerCase()}`, link: `/vendors/${v.id}`,
    })),
    assets: assets.map((a) => ({
      id: a.id, group: 'assets', title: a.name, subtitle: `${a.assetTag}${a.location ? ` · ${a.location}` : ''}`,
      link: `/inventory/assets/${a.id}`,
    })),
    inventory: stock.map((i) => ({
      id: i.id, group: 'inventory', title: i.name, subtitle: `${i.sku}${i.vendor ? ` · ${i.vendor.name}` : ''}`, link: `/inventory/items/${i.id}`,
    })),
    orders: orders.map((o) => ({
      id: o.id, group: 'orders', title: o.poNumber, subtitle: `${o.vendor.name} · ${money(o.totalCents)} · ${o.status.replaceAll('_', ' ').toLowerCase()}`,
      link: `/vendors/orders/${o.id}`,
    })),
    bills: bills.map((b) => ({
      id: b.id, group: 'bills', title: b.billNumber, subtitle: `${b.vendor.name} · ${money(b.amountCents)} · ${b.status.toLowerCase()}`,
      link: `/finance/payables/${b.id}`,
    })),
    invoices: invoices.map((i) => ({
      id: i.id, group: 'invoices', title: i.invoiceNumber, subtitle: `${i.customer.name} · ${money(i.totalCents)} · ${i.status.toLowerCase()}`,
      link: `/finance/receivables/${i.id}`,
    })),
    compliance: compliance.map((c) => ({
      id: c.id, group: 'compliance', title: c.title, subtitle: `${c.authority} · due ${toIsoDay(c.dueDate)}`,
      link: `/legal/compliance/${c.id}`,
    })),
    documents: documents.map((d) => ({
      id: d.id, group: 'documents', title: d.title, subtitle: d.fileName, link: `/documents/${d.id}`,
    })),
    sops: sops.map((s) => ({ id: s.id, group: 'sops', title: s.title, subtitle: `${s.docNumber} · ${s.status.toLowerCase().replace('_', ' ')}`, link: `/operations/sops/${s.id}` })),
    incidents: incidents.map((i) => ({
      id: i.id, group: 'incidents', title: i.title, subtitle: `${i.number} · ${i.severity.toLowerCase()} · ${i.status.toLowerCase().replace('_', ' ')}`, link: `/operations/incidents/${i.id}`,
    })),
    contracts: contracts.map((c) => ({
      id: c.id, group: 'contracts', title: c.title, subtitle: `${c.contractNumber ?? ''} · ${c.vendor?.name ?? c.counterparty ?? ''}`, link: `/legal/contracts/${c.id}`,
    })),
    legal: legal.map((r) => ({
      id: r.id, group: 'legal', title: r.title, subtitle: `${r.issuer}${r.referenceNumber ? ` · ${r.referenceNumber}` : ''}`, link: `/legal/records/${r.id}`,
    })),
  };

  const groups = (Object.keys(hits) as SearchGroup[])
    .filter((g) => hits[g].length > 0)
    .map((g) => ({ group: g, label: LABELS[g], hits: hits[g] }));
  return { query: q, total: groups.reduce((s, g) => s + g.hits.length, 0), groups };
}
