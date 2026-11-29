import type { Asset } from '@prisma/client';
import { prisma } from '../../database/client';
import { monthEnd, monthOf, toIsoDay } from '../../utils/dates';
import { buildSchedule, monthDepreciation, type DepreciableAsset } from '../assets/depreciationMath';
import { audit, conflict, type AccountingContext, type Db } from './context';
import { postEntry } from './posting';

export const depreciableOf = (a: Pick<Asset, 'costCents' | 'salvageCents' | 'usefulLifeMonths' | 'depreciationStart' | 'inServiceDate' | 'status'>): DepreciableAsset => ({
  costCents: a.costCents,
  salvageCents: a.salvageCents,
  usefulLifeMonths: a.usefulLifeMonths,
  startMonth: monthOf(toIsoDay(a.depreciationStart ?? a.inServiceDate)),
  active: a.status !== 'DISPOSED' && a.status !== 'RETIRED',
});

async function postedByAsset(db: Db, assetIds: string[]) {
  const rows = await db.assetDepreciation.findMany({ where: { assetId: { in: assetIds } }, orderBy: { month: 'asc' } });
  const map = new Map<string, Array<{ month: string; amountCents: number }>>();
  for (const r of rows) map.set(r.assetId, [...(map.get(r.assetId) ?? []), { month: r.month, amountCents: r.amountCents }]);
  return map;
}

/** Per-asset schedule: accumulated depreciation (posted) and book value through a month, plus the projected charge. */
export async function depreciationSchedule(companyId: string, throughMonth: string) {
  const assets = await prisma.asset.findMany({ where: { companyId }, orderBy: { assetTag: 'asc' } });
  const posted = await postedByAsset(prisma, assets.map((a) => a.id));
  const rows = assets.map((a) => {
    const model = depreciableOf(a);
    const schedule = buildSchedule(model, posted.get(a.id) ?? []);
    const through = schedule.filter((r) => r.month <= throughMonth);
    const accumulated = through.at(-1)?.accumulatedCents ?? 0;
    const postedRows = posted.get(a.id) ?? [];
    const postedCents = postedRows.reduce((s, r) => s + r.amountCents, 0);
    const monthly = monthDepreciation(model, throughMonth, { postedCents, monthsPosted: postedRows.length });
    return {
      assetId: a.id, assetTag: a.assetTag, name: a.name, category: a.category,
      inService: toIsoDay(a.inServiceDate), costCents: a.costCents, salvageCents: a.salvageCents,
      usefulLifeMonths: a.usefulLifeMonths, monthlyCents: monthly, monthsDepreciated: through.length,
      accumulatedCents: accumulated, bookValueCents: a.costCents - accumulated, postedCents,
    };
  });
  return {
    throughMonth,
    assets: rows,
    totals: {
      costCents: rows.reduce((s, r) => s + r.costCents, 0),
      accumulatedCents: rows.reduce((s, r) => s + r.accumulatedCents, 0),
      bookValueCents: rows.reduce((s, r) => s + r.bookValueCents, 0),
      monthlyCents: rows.reduce((s, r) => s + r.monthlyCents, 0),
    },
  };
}

/** What each asset would be charged for `month`, given what has been posted so far. */
export async function depreciationLines(db: Db, companyId: string, month: string) {
  const assets = await db.asset.findMany({ where: { companyId }, orderBy: { assetTag: 'asc' } });
  const posted = await postedByAsset(db, assets.map((a) => a.id));
  return assets.flatMap((a) => {
    const rows = posted.get(a.id) ?? [];
    if (rows.some((r) => r.month >= month)) return []; // already charged for this month (or later)
    const amount = monthDepreciation(depreciableOf(a), month, { postedCents: rows.reduce((s, r) => s + r.amountCents, 0), monthsPosted: rows.length });
    return amount > 0 ? [{ asset: a, amountCents: amount }] : [];
  });
}

export async function depreciationForMonth(companyId: string, month: string) {
  return (await depreciationLines(prisma, companyId, month)).reduce((s, l) => s + l.amountCents, 0);
}

/** Posts the month-end depreciation entry and the per-asset detail behind it. Refuses to post a month twice. */
export async function runDepreciation(ctx: AccountingContext, month: string) {
  const reference = `DEP-${month}`;
  const existing = await prisma.journalEntry.findFirst({
    where: { companyId: ctx.companyId, reference, status: 'POSTED', reversedBy: null },
  });
  if (existing) throw conflict(`Depreciation for ${month} is already posted`);
  return prisma.$transaction(async (tx) => {
    const lines = await depreciationLines(tx, ctx.companyId, month);
    const amount = lines.reduce((s, l) => s + l.amountCents, 0);
    if (amount <= 0) throw conflict(`No depreciation is due for ${month}`);
    const [expense, accumulated] = await Promise.all([
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '6900' } }),
      tx.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '1590' } }),
    ]);
    const entry = await postEntry(tx, ctx, {
      date: monthEnd(month), memo: `Depreciation & amortization – ${month}`, reference, source: 'DEPRECIATION',
      lines: [
        { accountId: expense.id, debitCents: amount, creditCents: 0 },
        { accountId: accumulated.id, debitCents: 0, creditCents: amount },
      ],
    });
    await tx.assetDepreciation.createMany({ data: lines.map((l) => ({ assetId: l.asset.id, month, amountCents: l.amountCents, journalEntryId: entry.id })) });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'JournalEntry', entityId: entry.id, summary: `Posted depreciation for ${month} (${lines.length} assets)` });
    return entry;
  });
}
