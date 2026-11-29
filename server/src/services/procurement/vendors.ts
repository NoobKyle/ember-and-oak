import type { VendorCreateInput } from '@ember/shared';
import type { z } from 'zod';
import type { purchaseItemSchema, vendorContractSchema } from '@ember/shared';
import { prisma } from '../../database/client';
import { nextNumber } from '../operations/people';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { billView, OPEN_BILL_STATUSES } from '../accounting/payables';
import { formatEntryNumber } from '../accounting/posting';
import { defaultAccountCode } from './defaults';
import { poSummary } from './orders';

type ContractInput = z.infer<typeof vendorContractSchema>;
type ItemInput = z.infer<typeof purchaseItemSchema>;

const SPENDING = ['OPEN', 'PARTIAL', 'PAID'];

export async function listVendors(companyId: string, today: string, filter: { q?: string; category?: string; status?: string }) {
  const yearAgo = fromIsoDay(addDays(today, -365));
  const vendors = await prisma.vendor.findMany({
    where: {
      companyId,
      ...(filter.category && { category: filter.category }),
      ...(filter.status && { status: filter.status }),
      ...(filter.q && { OR: [{ name: { contains: filter.q } }, { vendorNumber: { contains: filter.q } }, { contactName: { contains: filter.q } }, { email: { contains: filter.q } }] }),
    },
    include: { bills: { where: { status: { in: SPENDING } }, select: { amountCents: true, paidCents: true, issueDate: true, status: true } } },
    orderBy: { vendorNumber: 'asc' },
  });
  return vendors.map((v) => ({
    id: v.id,
    vendorNumber: v.vendorNumber,
    name: v.name,
    category: v.category,
    contactName: v.contactName,
    email: v.email,
    phone: v.phone,
    paymentTerms: v.paymentTerms,
    contractStatus: v.contractStatus,
    contractEndDate: v.contractEndDate ? toIsoDay(v.contractEndDate) : null,
    status: v.status,
    requiresPo: v.requiresPo,
    outstandingCents: v.bills.filter((b) => OPEN_BILL_STATUSES.includes(b.status)).reduce((s, b) => s + b.amountCents - b.paidCents, 0),
    spend12mCents: v.bills.filter((b) => b.issueDate >= yearAgo).reduce((s, b) => s + b.amountCents, 0),
  }));
}

export async function getVendorProfile(companyId: string, id: string, today: string) {
  const v = await prisma.vendor.findFirst({
    where: { id, companyId },
    include: {
      contracts: { orderBy: { startDate: 'desc' } },
      insurancePolicies: { where: { status: { not: 'RENEWED' } }, orderBy: { expiresOn: 'desc' } },
      vendorNotes: { orderBy: { date: 'desc' } },
      items: { include: { account: true }, orderBy: { sku: 'asc' } },
      purchaseOrders: { include: { vendor: true, lines: true }, orderBy: { orderDate: 'desc' } },
      bills: { include: { vendor: true, payments: { include: { entry: true } } }, orderBy: { issueDate: 'desc' } },
      documents: { select: { id: true, title: true, category: true, expiresAt: true }, orderBy: { createdAt: 'desc' } },
      assets: { orderBy: { assetTag: 'asc' } },
      maintenanceTasks: { include: { asset: true }, orderBy: { dueDate: 'desc' } },
      inventoryItems: { orderBy: { name: 'asc' } },
    },
  });
  if (!v) throw AppError.notFound('Vendor not found');
  const yearAgo = addDays(today, -365);
  const spending = v.bills.filter((b) => SPENDING.includes(b.status));
  return {
    id: v.id,
    vendorNumber: v.vendorNumber,
    name: v.name,
    category: v.category,
    status: v.status,
    statusReason: v.statusReason,
    paymentTerms: v.paymentTerms,
    accountNumber: v.accountNumber,
    taxIdRef: v.taxIdRef,
    w9OnFile: v.w9OnFile,
    requiresPo: v.requiresPo,
    notes: v.notes,
    contact: { name: v.contactName, email: v.email, phone: v.phone, website: v.website, addressLine1: v.addressLine1, city: v.city, state: v.state, postalCode: v.postalCode },
    contract: { status: v.contractStatus, startDate: v.contractStartDate ? toIsoDay(v.contractStartDate) : null, endDate: v.contractEndDate ? toIsoDay(v.contractEndDate) : null },
    totals: {
      lifetimeCents: spending.reduce((s, b) => s + b.amountCents, 0),
      last12mCents: spending.filter((b) => toIsoDay(b.issueDate) > yearAgo).reduce((s, b) => s + b.amountCents, 0),
      outstandingCents: spending.filter((b) => OPEN_BILL_STATUSES.includes(b.status)).reduce((s, b) => s + b.amountCents - b.paidCents, 0),
      overdueCents: spending.filter((b) => OPEN_BILL_STATUSES.includes(b.status) && toIsoDay(b.dueDate) < today).reduce((s, b) => s + b.amountCents - b.paidCents, 0),
      invoices: v.bills.length,
      purchaseOrders: v.purchaseOrders.length,
    },
    contracts: v.contracts.map((c) => ({
      id: c.id, contractNumber: c.contractNumber, title: c.title, type: c.type, startDate: toIsoDay(c.startDate), endDate: c.endDate ? toIsoDay(c.endDate) : null, autoRenew: c.autoRenew,
      annualValueCents: c.annualValueCents, terms: c.terms, status: c.status,
    })),
    policies: v.insurancePolicies.map((p) => ({ id: p.id, policyNumber: p.policyNumber, title: p.title, expiresOn: toIsoDay(p.expiresOn), premiumCents: p.premiumCents, status: p.status })),
    purchaseOrders: v.purchaseOrders.slice(0, 50).map((o) => poSummary(o, today)),
    invoices: v.bills.slice(0, 60).map((b) => ({ ...billView(b, today), matchStatus: b.matchStatus })),
    payments: v.bills
      .flatMap((b) => b.payments.map((p) => ({ id: p.id, billId: b.id, billNumber: b.billNumber, date: toIsoDay(p.date), amountCents: p.amountCents, method: p.method, entry: { id: p.entryId, number: formatEntryNumber(p.entry.entryNumber) } })))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60),
    items: v.items.map((i) => ({ id: i.id, sku: i.sku, name: i.name, unit: i.unit, unitPriceCents: i.unitPriceCents, isActive: i.isActive, account: { id: i.accountId, code: i.account.code, name: i.account.name } })),
    notesLog: v.vendorNotes.map((n) => ({ id: n.id, date: toIsoDay(n.date), author: n.authorName, body: n.body })),
    documents: v.documents.map((d) => ({ id: d.id, title: d.title, category: d.category, expiresAt: d.expiresAt ? toIsoDay(d.expiresAt) : null })),
    assets: v.assets.map((a) => ({ id: a.id, assetTag: a.assetTag, name: a.name, category: a.category, purchaseDate: toIsoDay(a.purchaseDate), costCents: a.costCents, status: a.status, warrantyExpiresOn: a.warrantyExpiresOn ? toIsoDay(a.warrantyExpiresOn) : null })),
    service: v.maintenanceTasks.map((t) => ({ id: t.id, type: t.type, title: t.title, status: t.status, dueDate: toIsoDay(t.dueDate), completedOn: t.completedOn ? toIsoDay(t.completedOn) : null, costCents: t.costCents, asset: t.asset ? { id: t.asset.id, assetTag: t.asset.assetTag } : null })),
    stockItems: v.inventoryItems.map((i) => ({ id: i.id, sku: i.sku, name: i.name, unit: i.unit })),
  };
}

const nullify = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === undefined ? undefined : v === '' ? null : v])) as T;

export async function createVendor(ctx: AccountingContext, input: VendorCreateInput) {
  if (await prisma.vendor.findFirst({ where: { companyId: ctx.companyId, name: input.name } })) throw conflict(`${input.name} is already a vendor`);
  const numbers = await prisma.vendor.findMany({ where: { companyId: ctx.companyId }, select: { vendorNumber: true } });
  const next = Math.max(1000, ...numbers.map((n) => Number(n.vendorNumber.slice(2)) || 0)) + 1;
  const vendor = await prisma.vendor.create({ data: { ...nullify(input), companyId: ctx.companyId, vendorNumber: `V-${next}`, status: 'ACTIVE' } });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'Vendor', entityId: vendor.id, summary: `Added vendor ${vendor.vendorNumber} ${vendor.name}` });
  return vendor;
}

async function loadVendor(ctx: AccountingContext, id: string) {
  const v = await prisma.vendor.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!v) throw AppError.notFound('Vendor not found');
  return v;
}

export async function updateVendor(ctx: AccountingContext, id: string, input: Partial<VendorCreateInput>) {
  const v = await loadVendor(ctx, id);
  if (input.name && input.name !== v.name && (await prisma.vendor.findFirst({ where: { companyId: ctx.companyId, name: input.name } }))) throw conflict(`${input.name} is already a vendor`);
  const updated = await prisma.vendor.update({ where: { id }, data: nullify(input) });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Vendor', entityId: id, summary: `Updated vendor ${v.name}`, changes: input });
  return updated;
}

export async function setVendorStatus(ctx: AccountingContext, id: string, status: 'ACTIVE' | 'ON_HOLD' | 'INACTIVE', reason: string) {
  const v = await loadVendor(ctx, id);
  if (status === 'INACTIVE') {
    const open = await prisma.purchaseOrder.count({ where: { vendorId: id, status: { in: ['SUBMITTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'] } } });
    if (open) throw conflict(`${v.name} has ${open} open purchase order${open === 1 ? '' : 's'}. Receive or cancel them first.`);
  }
  const updated = await prisma.vendor.update({ where: { id }, data: { status, statusReason: status === 'ACTIVE' ? null : reason } });
  await prisma.vendorNote.create({ data: { companyId: ctx.companyId, vendorId: id, date: fromIsoDay(ctx.businessDate), authorName: await authorName(ctx), body: `Status changed to ${status.replace('_', ' ').toLowerCase()}: ${reason}` } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'Vendor', entityId: id, summary: `${v.name} set to ${status}`, changes: { reason } });
  return updated;
}

async function authorName(ctx: AccountingContext) {
  const u = await prisma.user.findUnique({ where: { id: ctx.userId } });
  return u ? `${u.firstName} ${u.lastName}` : 'Owner';
}

export async function addVendorNote(ctx: AccountingContext, id: string, body: string) {
  await loadVendor(ctx, id);
  return prisma.vendorNote.create({ data: { companyId: ctx.companyId, vendorId: id, date: fromIsoDay(ctx.businessDate), authorName: await authorName(ctx), body } });
}

/** Keeps the vendor's "current contract" summary in step with its contracts. */
export async function syncContractSummary(vendorId: string) {
  const contracts = await prisma.vendorContract.findMany({ where: { vendorId }, orderBy: [{ startDate: 'desc' }] });
  const current = contracts.find((c) => c.status !== 'EXPIRED') ?? contracts[0];
  await prisma.vendor.update({
    where: { id: vendorId },
    data: current
      ? { contractStatus: current.status, contractStartDate: current.startDate, contractEndDate: current.endDate }
      : { contractStatus: 'NONE', contractStartDate: null, contractEndDate: null },
  });
}

export async function nextContractNumber(companyId: string) {
  const rows = await prisma.vendorContract.findMany({ where: { companyId }, select: { contractNumber: true } });
  return nextNumber('CT', rows.map((r) => r.contractNumber), 1, 3);
}

const contractStatus = (input: ContractInput, today: string) =>
  input.endDate && input.endDate < today ? 'EXPIRED' : !input.endDate ? 'MONTH_TO_MONTH' : 'ACTIVE';

export async function saveContract(ctx: AccountingContext, vendorId: string, input: ContractInput, contractId?: string) {
  const v = await loadVendor(ctx, vendorId);
  if (input.endDate && input.endDate < input.startDate) throw AppError.badRequest('End date cannot be before the start date');
  const data = {
    title: input.title, type: input.type, startDate: fromIsoDay(input.startDate), endDate: input.endDate ? fromIsoDay(input.endDate) : null,
    autoRenew: input.autoRenew, annualValueCents: input.annualValueCents ?? null, terms: input.terms ?? null, status: contractStatus(input, ctx.businessDate),
  };
  const contract = contractId
    ? await prisma.vendorContract.update({ where: { id: (await prisma.vendorContract.findFirstOrThrow({ where: { id: contractId, vendorId } })).id }, data })
    : await prisma.vendorContract.create({ data: { ...data, companyId: ctx.companyId, vendorId, contractNumber: await nextContractNumber(ctx.companyId), counterparty: v.name, parties: `Ember & Oak Coffee Co., LLC and ${v.name}` } });
  await syncContractSummary(vendorId);
  await audit(prisma, ctx, { action: contractId ? 'UPDATE' : 'CREATE', entityType: 'VendorContract', entityId: contract.id, summary: `${contractId ? 'Updated' : 'Added'} contract "${input.title}" for ${v.name}` });
  return contract;
}

export async function deleteContract(ctx: AccountingContext, vendorId: string, contractId: string) {
  await loadVendor(ctx, vendorId);
  const c = await prisma.vendorContract.findFirst({ where: { id: contractId, vendorId } });
  if (!c) throw AppError.notFound('Contract not found');
  await prisma.vendorContract.delete({ where: { id: contractId } });
  await syncContractSummary(vendorId);
}

export async function saveItem(ctx: AccountingContext, vendorId: string, input: ItemInput, itemId?: string) {
  const v = await loadVendor(ctx, vendorId);
  const accountId = input.accountId ?? (await prisma.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: defaultAccountCode(v.category) } })).id;
  const clash = await prisma.purchaseItem.findFirst({ where: { vendorId, sku: input.sku, ...(itemId && { id: { not: itemId } }) } });
  if (clash) throw conflict(`SKU ${input.sku} already exists for ${v.name}`);
  const data = { sku: input.sku, name: input.name, unit: input.unit, unitPriceCents: input.unitPriceCents, accountId, isActive: input.isActive };
  return itemId
    ? prisma.purchaseItem.update({ where: { id: (await prisma.purchaseItem.findFirstOrThrow({ where: { id: itemId, vendorId } })).id }, data })
    : prisma.purchaseItem.create({ data: { ...data, companyId: ctx.companyId, vendorId } });
}

export async function vendorCatalog(companyId: string, vendorId: string) {
  return prisma.purchaseItem.findMany({ where: { companyId, vendorId, isActive: true }, orderBy: { sku: 'asc' } });
}
