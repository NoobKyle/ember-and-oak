import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, toIsoDay } from '../../utils/dates';
import { complianceCalendar } from '../compliance/calendar';
import { listContracts, listPolicies } from './contracts';
import { listInspections, listRecords } from './records';

export async function legalOverview(companyId: string, today: string) {
  const [records, calendar, policies, contracts, inspections, company] = await Promise.all([
    listRecords(companyId, today, {}),
    complianceCalendar(prisma, companyId, today, { from: today, to: addDays(today, 90) }),
    listPolicies(companyId, today),
    listContracts(companyId, today, {}),
    listInspections(companyId),
    prisma.company.findUniqueOrThrow({ where: { id: companyId } }),
  ]);
  const byKind: Record<string, number> = {};
  for (const r of records) byKind[r.kind] = (byKind[r.kind] ?? 0) + 1;
  const overdue = (await complianceCalendar(prisma, companyId, today, { from: addDays(today, -365), to: today })).filter((e) => e.stage === 'OVERDUE');
  const health = inspections.find((i) => i.type !== 'FIRE' && i.score !== null);
  return {
    entity: {
      legalName: company.legalName, entityType: company.entityType, ownership: company.ownership, formationState: company.formationState,
      formedOn: company.formedOn ? toIsoDay(company.formedOn) : null, ein: company.ein,
    },
    records: { total: records.length, byKind, expiringSoon: records.filter((r) => r.expiringSoon).map((r) => ({ id: r.id, title: r.title, expiresOn: r.expiresOn, daysToExpiry: r.daysToExpiry })) },
    calendar: { next90: calendar.length, dueSoon: calendar.filter((e) => e.stage === 'DUE_SOON' || e.stage === 'DUE_TODAY').length, overdue: overdue.length, upcoming: [...overdue, ...calendar].slice(0, 8) },
    insurance: {
      policies: policies.length, annualPremiumCents: policies.reduce((s, p) => s + p.premiumCents, 0),
      nextExpiry: policies.map((p) => p.expiresOn).sort()[0] ?? null, pendingRenewal: policies.filter((p) => p.status === 'PENDING_RENEWAL').length,
    },
    contracts: {
      active: contracts.filter((c) => c.status !== 'EXPIRED').length, expiring: contracts.filter((c) => c.status === 'EXPIRING').map((c) => ({ id: c.id, title: c.title, noticeBy: c.noticeBy, renewsOn: c.renewsOn })),
      annualValueCents: contracts.filter((c) => c.status !== 'EXPIRED').reduce((s, c) => s + (c.annualValueCents ?? 0), 0),
    },
    inspections: { latestHealth: health ?? null, openViolations: inspections.reduce((s, i) => s + i.openViolations, 0) },
  };
}

// ── Documents ──────────────────────────────────────────────────────────────

export async function listDocuments(companyId: string, today: string, filter: { category?: string; q?: string; expiring?: boolean; includeHr?: boolean }) {
  const rows = await prisma.document.findMany({
    where: {
      companyId,
      ...(filter.category ? { category: filter.category } : filter.includeHr ? {} : { category: { not: 'HR' } }),
      ...(filter.q && { OR: [{ title: { contains: filter.q } }, { description: { contains: filter.q } }, { fileName: { contains: filter.q } }] }),
      ...(filter.expiring && { expiresAt: { not: null, lte: new Date(`${addDays(today, 90)}T23:59:59Z`) } }),
    },
    include: {
      vendor: { select: { id: true, name: true } }, employee: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { contracts: true, legalRecords: true, policies: true, complianceItems: true, inspections: true, sops: true } },
    },
    orderBy: [{ category: 'asc' }, { issuedAt: 'desc' }],
  });
  return rows.map((d) => {
    const expires = d.expiresAt ? toIsoDay(d.expiresAt) : null;
    const c = d._count;
    return {
      id: d.id, title: d.title, category: d.category, documentType: d.documentType, fileName: d.fileName, sizeBytes: d.sizeBytes,
      issuedAt: d.issuedAt ? toIsoDay(d.issuedAt) : null, expiresAt: expires, expired: Boolean(expires && expires < today), status: d.status,
      vendor: d.vendor, employee: d.employee ? { id: d.employee.id, name: `${d.employee.firstName} ${d.employee.lastName}` } : null,
      links: c.contracts + c.legalRecords + c.policies + c.complianceItems + c.inspections + c.sops, hasBody: Boolean(d.body),
    };
  });
}

/** One document with everything that points at it. */
export async function getDocument(companyId: string, id: string, today: string) {
  const d = await prisma.document.findFirst({
    where: { id, companyId },
    include: {
      vendor: { select: { id: true, name: true } }, employee: { select: { id: true, firstName: true, lastName: true } },
      contracts: { select: { id: true, contractNumber: true, title: true } }, legalRecords: { select: { id: true, title: true, kind: true } },
      policies: { select: { id: true, policyNumber: true, title: true } }, complianceItems: { select: { id: true, title: true, dueDate: true, status: true } },
      inspections: { select: { id: true, number: true, date: true, type: true } }, sops: { select: { id: true, docNumber: true, title: true } },
    },
  });
  if (!d) throw AppError.notFound('Document not found');
  const expires = d.expiresAt ? toIsoDay(d.expiresAt) : null;
  const links = [
    ...d.contracts.map((c) => ({ label: `Contract ${c.contractNumber ?? ''} ${c.title}`.replace(/\s+/g, ' '), href: `/legal/contracts/${c.id}` })),
    ...d.legalRecords.map((r) => ({ label: r.title, href: `/legal/records/${r.id}` })),
    ...d.policies.map((p) => ({ label: `Policy ${p.policyNumber}: ${p.title}`, href: `/legal/insurance/${p.id}` })),
    ...d.complianceItems.map((c) => ({ label: `${c.title} (${c.status.toLowerCase()})`, href: `/legal/compliance/${c.id}` })),
    ...d.inspections.map((i) => ({ label: `Inspection ${i.number} (${toIsoDay(i.date)})`, href: `/legal/inspections/${i.id}` })),
    ...d.sops.map((s) => ({ label: `${s.docNumber} ${s.title}`, href: `/operations/sops/${s.id}` })),
    ...(d.vendor ? [{ label: `Vendor: ${d.vendor.name}`, href: `/vendors/${d.vendor.id}` }] : []),
    ...(d.employee ? [{ label: `Employee: ${d.employee.firstName} ${d.employee.lastName}`, href: `/employees/${d.employee.id}` }] : []),
  ];
  return {
    id: d.id, title: d.title, category: d.category, documentType: d.documentType, description: d.description, fileName: d.fileName, mimeType: d.mimeType,
    sizeBytes: d.sizeBytes, issuedAt: d.issuedAt ? toIsoDay(d.issuedAt) : null, expiresAt: expires, expired: Boolean(expires && expires < today),
    status: d.status, body: d.body, links,
  };
}
