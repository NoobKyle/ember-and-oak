import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/database/client';
import { runSeed } from '../src/database/seeds';
import { AS_OF } from '../src/database/seeds/constants';
import { simulateBusiness } from '../src/database/seeds/simulate';
import { verifyDatabase } from '../src/database/verify';

afterAll(() => prisma.$disconnect());

describe('business history seed', () => {
  it('passes every consistency check', async () => {
    const report = await verifyDatabase(prisma);
    const failed = report.checks.filter((c) => !c.passed);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
  });

  it('is idempotent: reseeding yields identical counts and balances', async () => {
    const first = await verifyDatabase(prisma);
    const countsBefore = await runSeed(prisma);
    const countsAfter = await runSeed(prisma);
    const second = await verifyDatabase(prisma);

    expect(countsAfter).toEqual(countsBefore);
    expect(second.balances).toEqual(first.balances);
    expect(await prisma.company.count()).toBe(1);
    expect(await prisma.employee.count({ where: { status: 'ACTIVE' } })).toBe(8);
    expect(await prisma.employee.count()).toBe(9); // + the seasonal hire in onboarding
  });

  it('simulation is deterministic', () => {
    const strip = (r: ReturnType<typeof simulateBusiness>) => ({
      sales: r.dailySales.map(({ entryId: _e, ...d }) => d),
      bills: r.bills.map(({ accrualEntryId: _a, paymentEntryId: _p, ...b }) => b),
      cash: r.ledger.balance('1000'),
    });
    expect(strip(simulateBusiness())).toEqual(strip(simulateBusiness()));
  });

  it('tells the intended business story', async () => {
    const report = await verifyDatabase(prisma);
    const closed = report.monthly.filter((m) => m.closed && m.revenue > 0);

    // Revenue varies: the holiday peak beats the January slump by a wide margin.
    const dec = closed.find((m) => m.month === '2025-12')!;
    const jan = closed.find((m) => m.month === '2026-01')!;
    expect(jan.revenue / dec.revenue).toBeLessThan(0.8);

    // Operational but not perfect: some losing months, some profitable ones.
    expect(closed.some((m) => m.netIncome < 0)).toBe(true);
    expect(closed.some((m) => m.netIncome > 0)).toBe(true);

    // Thin cash early on: lowest balance under two weeks of operating costs.
    const lowest = Math.min(...report.monthly.filter((m) => m.month >= '2025-06').map((m) => m.lowestCash));
    expect(lowest).toBeLessThan(15_000_00);

    // Overdue is derived from the due date, not stored.
    const overdue = await prisma.vendorBill.count({ where: { status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { lt: new Date(`${AS_OF}T00:00:00Z`) } } });
    expect(overdue).toBeGreaterThanOrEqual(3);

    const lastSale = await prisma.dailySales.findFirst({ orderBy: { date: 'desc' } });
    expect(lastSale!.date.toISOString().slice(0, 10) <= AS_OF).toBe(true);
  });
});
