import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { fromIsoDay, toIsoDay } from '../../utils/dates';
import { formatEntryNumber, totals } from './posting';

export interface JournalListQuery {
  status?: 'DRAFT' | 'POSTED';
  source?: string;
  from?: string;
  to?: string;
  accountId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

/** Where an entry came from, so the UI can link back to the source document. */
async function sourceLinks(entryIds: string[]) {
  const [bills, billPayments, invoices, invoicePayments] = await Promise.all([
    prisma.vendorBill.findMany({ where: { accrualEntryId: { in: entryIds } }, select: { id: true, billNumber: true, accrualEntryId: true } }),
    prisma.vendorPayment.findMany({ where: { entryId: { in: entryIds } }, select: { billId: true, entryId: true, bill: { select: { billNumber: true } } } }),
    prisma.customerInvoice.findMany({ where: { accrualEntryId: { in: entryIds } }, select: { id: true, invoiceNumber: true, accrualEntryId: true } }),
    prisma.customerPayment.findMany({ where: { entryId: { in: entryIds } }, select: { invoiceId: true, entryId: true, invoice: { select: { invoiceNumber: true } } } }),
  ]);
  const links = new Map<string, { label: string; href: string }>();
  for (const b of bills) links.set(b.accrualEntryId!, { label: `Bill ${b.billNumber}`, href: `/finance/payables/${b.id}` });
  for (const p of billPayments) links.set(p.entryId, { label: `Payment · ${p.bill.billNumber}`, href: `/finance/payables/${p.billId}` });
  for (const i of invoices) links.set(i.accrualEntryId!, { label: `Invoice ${i.invoiceNumber}`, href: `/finance/receivables/${i.id}` });
  for (const p of invoicePayments) links.set(p.entryId, { label: `Receipt · ${p.invoice.invoiceNumber}`, href: `/finance/receivables/${p.invoiceId}` });
  return links;
}

export async function listEntries(companyId: string, q: JournalListQuery) {
  const where: Prisma.JournalEntryWhereInput = {
    companyId,
    ...(q.status && { status: q.status }),
    ...(q.source && { source: q.source }),
    ...((q.from || q.to) && {
      date: { ...(q.from && { gte: fromIsoDay(q.from) }), ...(q.to && { lte: new Date(`${q.to}T23:59:59.999Z`) }) },
    }),
    ...(q.accountId && { lines: { some: { accountId: q.accountId } } }),
    ...(q.q && {
      OR: [
        { memo: { contains: q.q } },
        { reference: { contains: q.q } },
        ...(/^(JE-)?\d+$/i.test(q.q) ? [{ entryNumber: Number(q.q.replace(/^JE-/i, '')) }] : []),
      ],
    }),
  };
  const [total, rows] = await Promise.all([
    prisma.journalEntry.count({ where }),
    prisma.journalEntry.findMany({
      where,
      include: { lines: { include: { account: { select: { code: true, name: true } } } }, reversedBy: { select: { id: true, entryNumber: true } } },
      orderBy: [{ date: 'desc' }, { entryNumber: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  const links = await sourceLinks(rows.map((r) => r.id));
  return {
    total,
    page: q.page,
    pageSize: q.pageSize,
    items: rows.map((e) => {
      const t = totals(e.lines);
      return {
        id: e.id,
        number: formatEntryNumber(e.entryNumber),
        date: toIsoDay(e.date),
        memo: e.memo,
        reference: e.reference,
        source: e.source,
        status: e.status,
        totalCents: t.debits,
        balanced: t.difference === 0,
        accounts: [...new Set(e.lines.map((l) => `${l.account.code} ${l.account.name}`))].slice(0, 3),
        lineCount: e.lines.length,
        reversed: Boolean(e.reversedBy),
        isReversal: Boolean(e.reversalOfId),
        sourceDocument: links.get(e.id) ?? null,
      };
    }),
  };
}

export async function getEntry(companyId: string, id: string) {
  const e = await prisma.journalEntry.findFirst({
    where: { id, companyId },
    include: {
      lines: { include: { account: true, vendor: { select: { id: true, name: true } }, employee: { select: { id: true, firstName: true, lastName: true } } } },
      reversalOf: { select: { id: true, entryNumber: true } },
      reversedBy: { select: { id: true, entryNumber: true } },
      createdBy: { select: { firstName: true, lastName: true } },
      postedBy: { select: { firstName: true, lastName: true } },
    },
  });
  if (!e) throw AppError.notFound('Journal entry not found');
  const t = totals(e.lines);
  const links = await sourceLinks([e.id]);
  return {
    id: e.id,
    number: formatEntryNumber(e.entryNumber),
    date: toIsoDay(e.date),
    memo: e.memo,
    reference: e.reference,
    source: e.source,
    status: e.status,
    postedAt: e.postedAt?.toISOString() ?? null,
    createdBy: e.createdBy ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : 'System import',
    postedBy: e.postedBy ? `${e.postedBy.firstName} ${e.postedBy.lastName}` : e.status === 'POSTED' ? 'System import' : null,
    totals: t,
    reversalOf: e.reversalOf ? { id: e.reversalOf.id, number: formatEntryNumber(e.reversalOf.entryNumber) } : null,
    reversedBy: e.reversedBy ? { id: e.reversedBy.id, number: formatEntryNumber(e.reversedBy.entryNumber) } : null,
    sourceDocument: links.get(e.id) ?? null,
    lines: e.lines.map((l) => ({
      id: l.id,
      accountId: l.accountId,
      accountCode: l.account.code,
      accountName: l.account.name,
      debitCents: l.debitCents,
      creditCents: l.creditCents,
      memo: l.memo,
      vendor: l.vendor,
      employee: l.employee ? { id: l.employee.id, name: `${l.employee.firstName} ${l.employee.lastName}` } : null,
    })),
  };
}
