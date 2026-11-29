import type { contractCreateSchema, contractListQuerySchema, contractRenewSchema, contractUpdateSchema, policyRenewSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from '../accounting/context';
import { parseJson } from '../operations/sops';
import { nextContractNumber, syncContractSummary } from '../procurement/vendors';

const day = (d: Date | null | undefined) => (d ? toIsoDay(d) : null);
const OUR_NAME = 'Ember & Oak Coffee Co., LLC';

type ContractRow = Awaited<ReturnType<typeof prisma.vendorContract.findFirstOrThrow>> & { vendor?: { id: string; name: string } | null; document?: { id: string; title: string } | null };

/**
 * Status as of today plus the dates that matter: when it ends, when it renews and the last day
 * to give notice. EXPIRING means the notice deadline or end date is within 30 days.
 */
export function contractDates(c: { status: string; startDate: string; endDate: string | null; renewalDate: string | null; noticeDays: number | null; autoRenew: boolean }, today: string) {
  const renewsOn = c.renewalDate ?? c.endDate;
  const noticeBy = renewsOn && c.noticeDays ? addDays(renewsOn, -c.noticeDays) : null;
  let status = c.status;
  if (c.endDate && c.endDate < today && !c.autoRenew) status = 'EXPIRED';
  else if (!c.endDate) status = c.status === 'EXPIRED' ? 'EXPIRED' : 'MONTH_TO_MONTH';
  const watch = noticeBy && noticeBy >= today ? noticeBy : renewsOn;
  const expiring = status !== 'EXPIRED' && status !== 'MONTH_TO_MONTH' && watch !== null && daysBetween(today, watch) <= 30;
  return { status: expiring && status === 'ACTIVE' ? 'EXPIRING' : status, renewsOn, noticeBy, daysToEnd: c.endDate ? daysBetween(today, c.endDate) : null, noticePassed: Boolean(noticeBy && noticeBy < today) };
}

function contractView(c: ContractRow, today: string) {
  const dates = contractDates({ status: c.status, startDate: toIsoDay(c.startDate), endDate: day(c.endDate), renewalDate: day(c.renewalDate), noticeDays: c.noticeDays, autoRenew: c.autoRenew }, today);
  return {
    id: c.id, contractNumber: c.contractNumber, title: c.title, type: c.type, vendor: c.vendor ?? null,
    counterparty: c.vendor?.name ?? c.counterparty, parties: c.parties ?? `${OUR_NAME} and ${c.vendor?.name ?? c.counterparty ?? '—'}`,
    effectiveOn: toIsoDay(c.startDate), endDate: day(c.endDate), renewalDate: day(c.renewalDate), noticeDays: c.noticeDays, autoRenew: c.autoRenew,
    annualValueCents: c.annualValueCents, totalValueCents: c.totalValueCents, paymentTerms: c.paymentTerms, terms: c.terms, notes: c.notes,
    storedStatus: c.status, ...dates, document: c.document ?? null,
  };
}

const include = { vendor: { select: { id: true, name: true } }, document: { select: { id: true, title: true } } };

export async function listContracts(companyId: string, today: string, filter: z.infer<typeof contractListQuerySchema>) {
  const rows = await prisma.vendorContract.findMany({
    where: {
      companyId, ...(filter.type && { type: filter.type }),
      ...(filter.q && { OR: [{ title: { contains: filter.q } }, { counterparty: { contains: filter.q } }, { contractNumber: { contains: filter.q } }, { vendor: { name: { contains: filter.q } } }] }),
    },
    include, orderBy: [{ contractNumber: 'asc' }],
  });
  const views = rows.map((c) => contractView(c, today));
  return filter.status ? views.filter((c) => (filter.status === 'CURRENT' ? c.status !== 'EXPIRED' : c.status === filter.status)) : views;
}

export async function getContract(companyId: string, id: string, today: string) {
  const c = await prisma.vendorContract.findFirst({ where: { id, companyId }, include: { ...include, policies: { select: { id: true, policyNumber: true, title: true, status: true } } } });
  if (!c) throw AppError.notFound('Contract not found');
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const [bills, history] = await Promise.all([
    c.vendorId
      ? prisma.vendorBill.findMany({ where: { companyId, vendorId: c.vendorId, status: { not: 'VOID' }, issueDate: { gte: fromIsoDay(yearStart), lte: fromIsoDay(today) } }, orderBy: { issueDate: 'desc' } })
      : [],
    prisma.auditLog.findMany({ where: { companyId, entityType: 'VendorContract', entityId: id }, orderBy: { createdAt: 'asc' } }),
  ]);
  return {
    ...contractView(c, today), policies: c.policies,
    spend: {
      yearToDateCents: bills.reduce((s, b) => s + b.amountCents, 0), paidCents: bills.reduce((s, b) => s + b.paidCents, 0), bills: bills.length,
      recent: bills.slice(0, 6).map((b) => ({ id: b.id, billNumber: b.billNumber, issueDate: toIsoDay(b.issueDate), amountCents: b.amountCents, status: b.status })),
    },
    history: history.map((h) => ({ at: h.createdAt.toISOString(), summary: h.summary ?? h.action })),
  };
}

export async function createContract(ctx: AccountingContext, input: z.infer<typeof contractCreateSchema>) {
  const vendor = input.vendorId ? await prisma.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } }) : null;
  if (input.vendorId && !vendor) throw AppError.badRequest('Vendor not found');
  if (input.documentId && !(await prisma.document.findFirst({ where: { id: input.documentId, companyId: ctx.companyId } }))) throw AppError.badRequest('Document not found');
  const counterparty = vendor?.name ?? input.counterparty!;
  const c = await prisma.vendorContract.create({
    data: {
      companyId: ctx.companyId, contractNumber: await nextContractNumber(ctx.companyId), vendorId: vendor?.id ?? null, counterparty, title: input.title, type: input.type,
      parties: input.parties ?? `${OUR_NAME} and ${counterparty}`, startDate: fromIsoDay(input.startDate), endDate: input.endDate ? fromIsoDay(input.endDate) : null,
      renewalDate: input.renewalDate ? fromIsoDay(input.renewalDate) : null, noticeDays: input.noticeDays ?? null, autoRenew: input.autoRenew,
      annualValueCents: input.annualValueCents ?? null, totalValueCents: input.totalValueCents ?? null, paymentTerms: input.paymentTerms ?? null, terms: input.terms ?? null,
      status: input.endDate && input.endDate < ctx.businessDate ? 'EXPIRED' : input.endDate ? 'ACTIVE' : 'MONTH_TO_MONTH', documentId: input.documentId ?? null,
    },
  });
  if (vendor) await syncContractSummary(vendor.id);
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'VendorContract', entityId: c.id, summary: `Added contract ${c.contractNumber}: ${input.title}` });
  return c;
}

export async function updateContract(ctx: AccountingContext, id: string, input: z.infer<typeof contractUpdateSchema>) {
  const c = await prisma.vendorContract.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!c) throw AppError.notFound('Contract not found');
  if (input.endDate && input.endDate < toIsoDay(c.startDate)) throw AppError.badRequest('End date cannot be before the start date');
  const opt = (v: string | null | undefined) => (v === undefined ? undefined : v ? fromIsoDay(v) : null);
  const updated = await prisma.vendorContract.update({
    where: { id },
    data: {
      ...(input.title && { title: input.title }), parties: input.parties, endDate: opt(input.endDate), renewalDate: opt(input.renewalDate),
      noticeDays: input.noticeDays, autoRenew: input.autoRenew, annualValueCents: input.annualValueCents, totalValueCents: input.totalValueCents,
      paymentTerms: input.paymentTerms, terms: input.terms, notes: input.notes, documentId: input.documentId,
    },
  });
  if (c.vendorId) await syncContractSummary(c.vendorId);
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'VendorContract', entityId: id, summary: `Updated contract ${c.contractNumber ?? c.title}`, changes: input });
  return updated;
}

/** Extends the term after a renewal is signed. */
export async function renewContract(ctx: AccountingContext, id: string, input: z.infer<typeof contractRenewSchema>) {
  const c = await prisma.vendorContract.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!c) throw AppError.notFound('Contract not found');
  if (!c.endDate) throw conflict('Month-to-month agreements have no term to renew');
  if (input.newEndDate <= toIsoDay(c.endDate)) throw AppError.badRequest('The new end date must be after the current one');
  const updated = await prisma.vendorContract.update({
    where: { id },
    data: {
      endDate: fromIsoDay(input.newEndDate), renewalDate: c.renewalDate ? fromIsoDay(input.newEndDate) : null, status: 'ACTIVE',
      ...(input.annualValueCents != null && { annualValueCents: input.annualValueCents }),
      notes: [c.notes, `${ctx.businessDate}: renewed through ${input.newEndDate}${input.note ? ` – ${input.note}` : ''}`].filter(Boolean).join('\n'),
    },
  });
  if (c.vendorId) await syncContractSummary(c.vendorId);
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'VendorContract', entityId: id, summary: `Renewed ${c.contractNumber ?? c.title} through ${input.newEndDate}` });
  return updated;
}

// ── Insurance ──────────────────────────────────────────────────────────────

type Coverage = { label: string; limitCents: number; note?: string | null };
type PolicyRow = Awaited<ReturnType<typeof prisma.insurancePolicy.findFirstOrThrow>> & {
  carrier?: { id: string; name: string } | null; document?: { id: string; title: string } | null; contract?: { id: string; contractNumber: string | null; title: string } | null;
};

function policyView(p: PolicyRow, today: string) {
  const expires = toIsoDay(p.expiresOn);
  const days = daysBetween(today, expires);
  let status = p.status;
  if ((status === 'ACTIVE' || status === 'PENDING_RENEWAL') && expires < today) status = 'EXPIRED';
  else if (status === 'ACTIVE' && days <= 60) status = 'PENDING_RENEWAL';
  return {
    id: p.id, policyNumber: p.policyNumber, type: p.type, title: p.title, carrier: p.carrier ?? null, contract: p.contract ?? null,
    effectiveOn: toIsoDay(p.effectiveOn), expiresOn: expires, daysToExpiry: days, premiumCents: p.premiumCents, deductibleCents: p.deductibleCents,
    coverages: parseJson<Coverage[]>(p.coverages, []), status, notes: p.notes, document: p.document ?? null, renewedFromId: p.renewedFromId,
  };
}

const policyInclude = {
  carrier: { select: { id: true, name: true } }, document: { select: { id: true, title: true } }, contract: { select: { id: true, contractNumber: true, title: true } },
};

export async function listPolicies(companyId: string, today: string, includePast = false) {
  const rows = await prisma.insurancePolicy.findMany({ where: { companyId, ...(includePast ? {} : { status: { not: 'RENEWED' } }) }, include: policyInclude, orderBy: [{ expiresOn: 'desc' }, { type: 'asc' }] });
  return rows.map((p) => policyView(p, today));
}

/** Policy detail with premiums actually billed by the carrier (Insurance expense, 6300). */
export async function getPolicy(companyId: string, id: string, today: string) {
  const p = await prisma.insurancePolicy.findFirst({ where: { id, companyId }, include: policyInclude });
  if (!p) throw AppError.notFound('Policy not found');
  const account = await prisma.ledgerAccount.findFirst({ where: { companyId, code: '6300' } });
  const [bills, terms] = await Promise.all([
    p.carrierVendorId && account
      ? prisma.vendorBill.findMany({ where: { companyId, vendorId: p.carrierVendorId, expenseAccountId: account.id, status: { not: 'VOID' } }, orderBy: { issueDate: 'desc' } })
      : [],
    prisma.insurancePolicy.findMany({ where: { companyId, type: p.type, id: { not: p.id } }, orderBy: { effectiveOn: 'desc' } }),
  ]);
  const inTerm = bills.filter((b) => toIsoDay(b.issueDate) >= toIsoDay(p.effectiveOn) && toIsoDay(b.issueDate) <= toIsoDay(p.expiresOn));
  return {
    ...policyView(p, today),
    premiums: {
      billedThisTermCents: inTerm.reduce((s, b) => s + b.amountCents, 0), paidThisTermCents: inTerm.reduce((s, b) => s + b.paidCents, 0),
      bills: bills.slice(0, 12).map((b) => ({ id: b.id, billNumber: b.billNumber, issueDate: toIsoDay(b.issueDate), description: b.description, amountCents: b.amountCents, status: b.status })),
    },
    otherTerms: terms.map((t) => ({ id: t.id, policyNumber: t.policyNumber, effectiveOn: toIsoDay(t.effectiveOn), expiresOn: toIsoDay(t.expiresOn), premiumCents: t.premiumCents, status: t.status })),
  };
}

/** Binds the next term. Premium bills keep arriving through Payables; this records coverage and dates only. */
export async function renewPolicy(ctx: AccountingContext, id: string, input: z.infer<typeof policyRenewSchema>) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.insurancePolicy.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!p) throw AppError.notFound('Policy not found');
    if (p.status === 'RENEWED') throw conflict('This term has already been renewed');
    if (input.effectiveOn < toIsoDay(p.effectiveOn)) throw AppError.badRequest('The new term must start after the current one');
    if (await tx.insurancePolicy.findFirst({ where: { companyId: ctx.companyId, policyNumber: input.policyNumber } })) throw conflict(`Policy ${input.policyNumber} already exists`);
    await tx.insurancePolicy.update({ where: { id }, data: { status: 'RENEWED' } });
    const next = await tx.insurancePolicy.create({
      data: {
        companyId: ctx.companyId, policyNumber: input.policyNumber, carrierVendorId: p.carrierVendorId, contractId: p.contractId, type: p.type,
        title: p.title.replace(/\d{4}/, input.effectiveOn.slice(0, 4)), effectiveOn: fromIsoDay(input.effectiveOn), expiresOn: fromIsoDay(input.expiresOn),
        premiumCents: input.premiumCents, deductibleCents: input.deductibleCents ?? p.deductibleCents,
        coverages: input.coverages ? JSON.stringify(input.coverages) : p.coverages, status: 'ACTIVE', renewedFromId: p.id, notes: input.notes ?? null,
      },
    });
    if (p.contractId) {
      const c = await tx.vendorContract.findUnique({ where: { id: p.contractId } });
      if (c?.endDate && toIsoDay(c.endDate) < input.expiresOn) {
        await tx.vendorContract.update({ where: { id: c.id }, data: { endDate: fromIsoDay(input.expiresOn), renewalDate: c.renewalDate ? fromIsoDay(input.expiresOn) : null, status: 'ACTIVE' } });
      }
    }
    const change = p.premiumCents ? Math.round(((input.premiumCents - p.premiumCents) / p.premiumCents) * 1000) / 10 : 0;
    await audit(tx, ctx, { action: 'CREATE', entityType: 'InsurancePolicy', entityId: next.id, summary: `Renewed ${p.title} as ${input.policyNumber} (${change >= 0 ? '+' : ''}${change}% premium)` });
    return next;
  }).then(async (next) => {
    const contract = next.contractId ? await prisma.vendorContract.findUnique({ where: { id: next.contractId } }) : null;
    if (contract?.vendorId) await syncContractSummary(contract.vendorId);
    return next;
  });
}
