import { prisma } from '../../database/client';
import { monthEnd, monthOf, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { postEntry } from './posting';

/** Straight-line monthly depreciation in integer cents (remainder lands in the final month). */
export function monthlyAmount(asset: { costCents: number; salvageCents: number; usefulLifeMonths: number }) {
  return Math.floor((asset.costCents - asset.salvageCents) / asset.usefulLifeMonths);
}

/** Months of depreciation an asset has accrued through `throughMonth` (inclusive). */
export function monthsDepreciated(inServiceMonth: string, throughMonth: string, life: number) {
  const [y1, m1] = inServiceMonth.split('-').map(Number) as [number, number];
  const [y2, m2] = throughMonth.split('-').map(Number) as [number, number];
  return Math.max(0, Math.min(life, (y2 - y1) * 12 + (m2 - m1) + 1));
}

/** Per-asset schedule: accumulated depreciation and book value through a month. */
export async function depreciationSchedule(companyId: string, throughMonth: string) {
  const assets = await prisma.asset.findMany({ where: { companyId }, orderBy: { assetTag: 'asc' } });
  const rows = assets.map((a) => {
    const monthly = monthlyAmount(a);
    const months = a.status === 'DISPOSED' ? 0 : monthsDepreciated(monthOf(toIsoDay(a.inServiceDate)), throughMonth, a.usefulLifeMonths);
    const depreciable = a.costCents - a.salvageCents;
    const accumulated = months >= a.usefulLifeMonths ? depreciable : monthly * months;
    return {
      assetId: a.id, assetTag: a.assetTag, name: a.name, category: a.category,
      inService: toIsoDay(a.inServiceDate), costCents: a.costCents, salvageCents: a.salvageCents,
      usefulLifeMonths: a.usefulLifeMonths, monthlyCents: monthly, monthsDepreciated: months,
      accumulatedCents: accumulated, bookValueCents: a.costCents - accumulated,
    };
  });
  return {
    throughMonth,
    assets: rows,
    totals: {
      costCents: rows.reduce((s, r) => s + r.costCents, 0),
      accumulatedCents: rows.reduce((s, r) => s + r.accumulatedCents, 0),
      bookValueCents: rows.reduce((s, r) => s + r.bookValueCents, 0),
      monthlyCents: rows.filter((r) => r.monthsDepreciated < r.usefulLifeMonths).reduce((s, r) => s + r.monthlyCents, 0),
    },
  };
}

/** Amount to post for one month: each in-service asset that still has depreciable value. */
export async function depreciationForMonth(companyId: string, month: string) {
  const assets = await prisma.asset.findMany({ where: { companyId, status: { not: 'DISPOSED' } } });
  return assets.reduce((sum, a) => {
    const startMonth = monthOf(toIsoDay(a.inServiceDate));
    if (startMonth > month) return sum;
    const prior = monthsDepreciated(startMonth, month, a.usefulLifeMonths + 1) - 1;
    if (prior >= a.usefulLifeMonths) return sum;
    const monthly = monthlyAmount(a);
    const isFinal = prior === a.usefulLifeMonths - 1;
    return sum + (isFinal ? a.costCents - a.salvageCents - monthly * prior : monthly);
  }, 0);
}

/** Posts the month-end depreciation entry. Refuses to post a month twice. */
export async function runDepreciation(ctx: AccountingContext, month: string) {
  const reference = `DEP-${month}`;
  const existing = await prisma.journalEntry.findFirst({
    where: { companyId: ctx.companyId, reference, status: 'POSTED', reversedBy: null },
  });
  if (existing) throw conflict(`Depreciation for ${month} is already posted`);
  const amount = await depreciationForMonth(ctx.companyId, month);
  if (amount <= 0) throw conflict(`No depreciation is due for ${month}`);

  const [expense, accumulated] = await Promise.all([
    prisma.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '6900' } }),
    prisma.ledgerAccount.findFirstOrThrow({ where: { companyId: ctx.companyId, code: '1590' } }),
  ]);
  return prisma.$transaction(async (tx) => {
    const entry = await postEntry(tx, ctx, {
      date: monthEnd(month), memo: `Depreciation & amortization – ${month}`, reference, source: 'DEPRECIATION',
      lines: [
        { accountId: expense.id, debitCents: amount, creditCents: 0 },
        { accountId: accumulated.id, debitCents: 0, creditCents: amount },
      ],
    });
    await audit(tx, ctx, { action: 'CREATE', entityType: 'JournalEntry', entityId: entry.id, summary: `Posted depreciation for ${month}` });
    return entry;
  });
}
