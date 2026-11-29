import type { AssetCategory, AssetCreateInput } from '@ember/shared';
import { assetUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { depreciableOf } from '../accounting/depreciation';
import { formatEntryNumber, postEntry } from '../accounting/posting';
import { TERMS_DAYS } from '../accounting/payables';
import { rematchBill } from '../procurement/matching';
import { buildSchedule } from './depreciationMath';

const TAG_PREFIX: Record<AssetCategory, string> = {
  ESPRESSO_EQUIPMENT: 'EQ', GRINDER: 'EQ', BREWING_EQUIPMENT: 'EQ', REFRIGERATION: 'RF', FREEZER: 'RF', DISHWASHING: 'DW',
  FURNITURE: 'FF', OTHER: 'FF', COMPUTER: 'IT', POS: 'IT', SECURITY: 'SC', LEASEHOLD_IMPROVEMENT: 'LH',
};
const ACCOUNT_FOR: Record<AssetCategory, string> = {
  ESPRESSO_EQUIPMENT: '1500', GRINDER: '1500', BREWING_EQUIPMENT: '1500', REFRIGERATION: '1500', FREEZER: '1500', DISHWASHING: '1500',
  FURNITURE: '1510', OTHER: '1510', COMPUTER: '1520', POS: '1520', SECURITY: '1520', LEASEHOLD_IMPROVEMENT: '1530',
};
const OPEN_TASK = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'];

async function postedRows(db: Db, assetIds: string[]) {
  const rows = await db.assetDepreciation.findMany({ where: { assetId: { in: assetIds } }, orderBy: { month: 'asc' } });
  const map = new Map<string, Array<{ month: string; amountCents: number; journalEntryId: string }>>();
  for (const r of rows) map.set(r.assetId, [...(map.get(r.assetId) ?? []), r]);
  return map;
}

export async function listAssets(companyId: string, today: string, filter: { q?: string; category?: string; status?: string }) {
  const assets = await prisma.asset.findMany({
    where: {
      companyId, ...(filter.category && { category: filter.category }), ...(filter.status && { status: filter.status }),
      ...(filter.q && { OR: [{ name: { contains: filter.q } }, { assetTag: { contains: filter.q } }, { serialNumber: { contains: filter.q } }, { location: { contains: filter.q } }] }),
    },
    include: { vendor: true, maintenanceTasks: { where: { status: { in: OPEN_TASK } } } },
    orderBy: { assetTag: 'asc' },
  });
  const posted = await postedRows(prisma, assets.map((a) => a.id));
  return assets.map((a) => {
    const rows = posted.get(a.id) ?? [];
    const accumulated = rows.reduce((s, r) => s + r.amountCents, 0);
    const schedule = buildSchedule(depreciableOf(a), rows, 1);
    const next = schedule.find((r) => !r.posted);
    const warranty = a.warrantyExpiresOn ? toIsoDay(a.warrantyExpiresOn) : null;
    return {
      id: a.id, assetTag: a.assetTag, name: a.name, category: a.category, location: a.location, condition: a.condition, status: a.status,
      purchaseDate: toIsoDay(a.purchaseDate), costCents: a.costCents, salvageCents: a.salvageCents, usefulLifeMonths: a.usefulLifeMonths,
      accumulatedCents: accumulated, bookValueCents: a.costCents - accumulated, monthlyCents: next?.amountCents ?? 0,
      monthsRemaining: Math.max(0, a.usefulLifeMonths - rows.length), fullyDepreciated: accumulated >= a.costCents - a.salvageCents,
      warrantyExpiresOn: warranty, warrantyDaysLeft: warranty ? daysBetween(today, warranty) : null,
      vendor: a.vendor ? { id: a.vendor.id, name: a.vendor.name } : null, openMaintenance: a.maintenanceTasks.length,
    };
  });
}

export async function getAsset(companyId: string, id: string, today: string) {
  const a = await prisma.asset.findFirst({
    where: { id, companyId },
    include: { vendor: true, loan: true, maintenanceTasks: { include: { vendor: true }, orderBy: { dueDate: 'desc' } } },
  });
  if (!a) throw AppError.notFound('Asset not found');
  const [rows, account, bill, readings, incidents] = await Promise.all([
    postedRows(prisma, [id]).then((m) => m.get(id) ?? []),
    a.accountId ? prisma.ledgerAccount.findUnique({ where: { id: a.accountId } }) : null,
    a.billId ? prisma.vendorBill.findUnique({ where: { id: a.billId } }) : null,
    // Equipment log readings for this asset (temperature log), newest first.
    prisma.checklistRunItem.findMany({
      where: { item: { assetId: id }, value: { not: null } }, include: { item: true, run: { select: { id: true, date: true } } },
      orderBy: { completedAt: 'desc' }, take: 14,
    }),
    prisma.incident.findMany({ where: { companyId, assetId: id }, orderBy: { occurredAt: 'desc' }, select: { id: true, number: true, title: true, status: true, severity: true, occurredAt: true } }),
  ]);
  const entries = new Map((await prisma.journalEntry.findMany({ where: { id: { in: rows.map((r) => r.journalEntryId) } }, select: { id: true, entryNumber: true } })).map((e) => [e.id, e.entryNumber]));
  const model = depreciableOf(a);
  const schedule = buildSchedule(model, rows).map((r) => {
    const posted = rows.find((x) => x.month === r.month);
    return { ...r, entry: posted ? { id: posted.journalEntryId, entryNumber: entries.get(posted.journalEntryId) ?? 0 } : null };
  });
  const accumulated = rows.reduce((s, r) => s + r.amountCents, 0);
  const warranty = a.warrantyExpiresOn ? toIsoDay(a.warrantyExpiresOn) : null;
  const maintenanceCost = a.maintenanceTasks.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).reduce((s, t) => s + (t.costCents ?? 0), 0);
  return {
    id: a.id, assetTag: a.assetTag, name: a.name, category: a.category, make: a.make, model: a.model, serialNumber: a.serialNumber,
    location: a.location, condition: a.condition, status: a.status, notes: a.notes,
    purchaseDate: toIsoDay(a.purchaseDate), inServiceDate: toIsoDay(a.inServiceDate),
    depreciationStart: toIsoDay(a.depreciationStart ?? a.inServiceDate), depreciationMethod: a.depreciationMethod,
    costCents: a.costCents, salvageCents: a.salvageCents, usefulLifeMonths: a.usefulLifeMonths,
    accumulatedCents: accumulated, bookValueCents: a.costCents - accumulated, monthsPosted: rows.length,
    monthsRemaining: Math.max(0, a.usefulLifeMonths - rows.length),
    nextMonthCents: schedule.find((r) => !r.posted)?.amountCents ?? 0,
    costLocked: rows.length > 0, startLocked: rows.length > 0,
    warrantyExpiresOn: warranty, warrantyActive: warranty ? warranty >= today : false, warrantyDaysLeft: warranty ? daysBetween(today, warranty) : null,
    vendor: a.vendor ? { id: a.vendor.id, name: a.vendor.name } : null,
    loan: a.loan ? { id: a.loan.id, lender: a.loan.lender } : null,
    account: account ? { id: account.id, code: account.code, name: account.name } : null,
    bill: bill ? { id: bill.id, billNumber: bill.billNumber, status: bill.status, amountCents: bill.amountCents } : null,
    maintenanceCostCents: maintenanceCost,
    schedule,
    readings: readings.map((r) => ({
      runId: r.run.id, date: toIsoDay(r.run.date), label: r.item.label, value: r.value, unit: r.item.unit, min: r.item.minValue, max: r.item.maxValue,
      outOfRange: r.outOfRange, at: r.completedAt?.toISOString() ?? null, note: r.note,
    })),
    incidents: incidents.map((i) => ({ ...i, occurredAt: i.occurredAt.toISOString() })),
    maintenance: a.maintenanceTasks.map((t) => ({
      id: t.id, requestNumber: t.requestNumber, type: t.type, title: t.title, status: t.status, priority: t.priority, dueDate: toIsoDay(t.dueDate),
      completedOn: t.completedOn ? toIsoDay(t.completedOn) : null, costCents: t.costCents, costMethod: t.costMethod,
      vendor: t.vendor ? { id: t.vendor.id, name: t.vendor.name } : null, inspectionResult: t.inspectionResult, claimStatus: t.claimStatus,
    })),
  };
}

/** A draft vendor bill (for approval in Payables) — used for asset purchases and maintenance. */
export async function draftVendorBill(db: Db, ctx: AccountingContext, input: { vendorId: string; billNumber?: string | null; description: string; issueDate: string; accountCode: string; amountCents: number }) {
  const vendor = await db.vendor.findFirst({ where: { id: input.vendorId, companyId: ctx.companyId } });
  if (!vendor) throw AppError.badRequest('Vendor not found');
  const account = await db.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: input.accountCode } });
  const billNumber = input.billNumber || `${vendor.vendorNumber}-${input.issueDate.replaceAll('-', '').slice(2)}`;
  const bill = await db.vendorBill.create({
    data: {
      companyId: ctx.companyId, vendorId: vendor.id, billNumber, description: input.description, issueDate: fromIsoDay(input.issueDate),
      dueDate: fromIsoDay(addDays(input.issueDate, TERMS_DAYS[vendor.paymentTerms] ?? 30)), amountCents: input.amountCents, status: 'DRAFT',
      expenseAccountId: account.id, lines: { create: [{ accountId: account.id, description: input.description, amountCents: input.amountCents }] },
    },
  });
  await rematchBill(db, bill.id, { today: ctx.businessDate });
  return bill;
}

export async function createAsset(ctx: AccountingContext, input: AssetCreateInput) {
  if (input.purchaseDate > ctx.businessDate) throw AppError.badRequest('Purchase date cannot be in the future');
  return prisma.$transaction(async (tx) => {
    const prefix = TAG_PREFIX[input.category];
    const existing = await tx.asset.findMany({ where: { companyId: ctx.companyId, assetTag: { startsWith: `${prefix}-` } }, select: { assetTag: true } });
    const next = Math.max(0, ...existing.map((e) => Number(e.assetTag.split('-')[1]) || 0)) + 1;
    const assetTag = `${prefix}-${String(next).padStart(3, '0')}`;
    const account = await tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: ACCOUNT_FOR[input.category] } });

    let billId: string | null = null;
    let entryNumber: number | null = null;
    const description = `Asset purchase ${assetTag}: ${input.name}`;
    if (input.funding === 'VENDOR_BILL') {
      billId = (await draftVendorBill(tx, ctx, { vendorId: input.vendorId!, billNumber: input.billNumber, description, issueDate: input.purchaseDate, accountCode: account.code, amountCents: input.costCents })).id;
    } else if (input.funding === 'CARD' || input.funding === 'CASH') {
      const credit = await tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: input.funding === 'CARD' ? '2050' : '1000' } });
      const entry = await postEntry(tx, ctx, {
        date: input.purchaseDate, memo: description, reference: assetTag, source: 'MANUAL',
        lines: [
          { accountId: account.id, debitCents: input.costCents, creditCents: 0, vendorId: input.vendorId ?? null },
          { accountId: credit.id, debitCents: 0, creditCents: input.costCents },
        ],
      });
      entryNumber = entry.entryNumber;
    }
    const asset = await tx.asset.create({
      data: {
        companyId: ctx.companyId, assetTag, name: input.name, category: input.category, make: input.make ?? null, model: input.model ?? null,
        serialNumber: input.serialNumber ?? null, location: input.location, condition: input.condition, purchaseDate: fromIsoDay(input.purchaseDate),
        inServiceDate: fromIsoDay(input.depreciationStart), depreciationStart: fromIsoDay(input.depreciationStart), costCents: input.costCents,
        salvageCents: input.salvageCents, usefulLifeMonths: input.usefulLifeMonths, warrantyExpiresOn: input.warrantyExpiresOn ? fromIsoDay(input.warrantyExpiresOn) : null,
        vendorId: input.vendorId ?? null, notes: input.notes ?? null, accountId: account.id, billId,
      },
    });
    await audit(tx, ctx, {
      action: 'CREATE', entityType: 'Asset', entityId: asset.id,
      summary: `Added ${assetTag} ${input.name}${billId ? ' with a draft vendor bill' : entryNumber ? `; posted ${formatEntryNumber(entryNumber)}` : ''}`,
    });
    return asset;
  });
}

/**
 * Salvage and useful life can change any time and apply prospectively (remaining book value over
 * remaining months). Cost and start date are fixed once depreciation has been posted.
 */
export async function updateAsset(ctx: AccountingContext, id: string, input: z.infer<typeof assetUpdateSchema>) {
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!a) throw AppError.notFound('Asset not found');
    const rows = await tx.assetDepreciation.findMany({ where: { assetId: id } });
    const posted = rows.reduce((s, r) => s + r.amountCents, 0);
    const changedCost = input.costCents !== undefined && input.costCents !== a.costCents;
    const start = a.depreciationStart ?? a.inServiceDate;
    const changedStart = input.depreciationStart !== undefined && input.depreciationStart !== toIsoDay(start);
    if (rows.length && changedCost) throw conflict(`${a.assetTag} has ${rows.length} months of depreciation posted. Its cost can't be edited; record an adjusting journal entry to the asset account instead.`);
    if (rows.length && changedStart) throw conflict(`Depreciation on ${a.assetTag} has already started (${rows.length} months posted), so the start date is fixed.`);
    if (changedCost && a.billId) {
      const bill = await tx.vendorBill.findUnique({ where: { id: a.billId } });
      if (bill && bill.status !== 'DRAFT' && bill.status !== 'VOID') throw conflict(`The cost was recorded on approved bill ${bill.billNumber}. Adjust it there.`);
    }
    const cost = input.costCents ?? a.costCents;
    const salvage = input.salvageCents ?? a.salvageCents;
    const life = input.usefulLifeMonths ?? a.usefulLifeMonths;
    if (salvage >= cost) throw AppError.badRequest('Salvage value must be below cost');
    if (life < rows.length) throw conflict(`Useful life can't be shorter than the ${rows.length} months already depreciated`);
    if (cost - salvage < posted) throw conflict(`Salvage value would leave less to depreciate than the ${(posted / 100).toFixed(2)} already posted`);
    if (life === rows.length && cost - salvage !== posted) throw conflict('A useful life equal to the months posted would leave value undepreciated; extend the life by at least one month');
    if (input.status === 'DISPOSED') throw conflict('Disposals need a gain/loss entry and are not supported yet. Mark the asset RETIRED instead.');
    const { costCents: _c, salvageCents: _s, usefulLifeMonths: _l, depreciationStart, warrantyExpiresOn, ...rest } = input;
    const updated = await tx.asset.update({
      where: { id },
      data: {
        ...rest, costCents: cost, salvageCents: salvage, usefulLifeMonths: life,
        ...(depreciationStart && { depreciationStart: fromIsoDay(depreciationStart), inServiceDate: fromIsoDay(depreciationStart) }),
        ...(warrantyExpiresOn !== undefined && { warrantyExpiresOn: warrantyExpiresOn ? fromIsoDay(warrantyExpiresOn) : null }),
      },
    });
    if (changedCost && a.billId) {
      const bill = await tx.vendorBill.findUnique({ where: { id: a.billId }, include: { lines: true } });
      if (bill?.status === 'DRAFT' && bill.lines.length === 1) {
        await tx.vendorBillLine.update({ where: { id: bill.lines[0]!.id }, data: { amountCents: cost } });
        await tx.vendorBill.update({ where: { id: bill.id }, data: { amountCents: cost } });
      }
    }
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'Asset', entityId: id, summary: `Updated ${a.assetTag}${input.usefulLifeMonths || input.salvageCents !== undefined ? ' (depreciation estimate changed prospectively)' : ''}`, changes: input });
    return updated;
  });
}

