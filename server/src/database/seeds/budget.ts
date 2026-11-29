import { applyRateBps } from '@ember/shared';
import { assetSeeds, depreciable } from './assets';
import { monthDepreciation } from '../../services/assets/depreciationMath';
import type { AccountCode } from './chartOfAccounts';
import { MONTHLY_NET_SALES_TARGET } from './constants';
import { ELECTRIC_BY_MONTH, WATER_GAS_BY_MONTH } from './simulate/expenses';

export const BUDGET_2026 = {
  name: 'FY2026 Operating Budget',
  fiscalYear: 2026,
  status: 'ACTIVE' as const,
  notes:
    'Prepared Dec 2025 with Okafor & Lane. Revenue targets assume ~3% growth over the 2025 run-rate. ' +
    'Did not anticipate the catering partnership, the March dairy price increase or the CAM reconciliation.',
};

const MONTHS = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);

/** Basis-point shares (integer) so budget math never uses floating-point money. */
const BPS = {
  beverage: 7_100, food: 2_300, retail: 600, decemberRetail: 1_000,
  coffee: 850, dairy: 620, foodCogs: 1_120, packaging: 300, syrups: 190,
  merchantFees: 285, growth: 10_300, decemberGrowth: 10_600,
};

/** Plan revenue: the owner's 2026 sales targets, nudged up for growth. */
function revenueTarget(month: string): number {
  const base = month === '2026-12' ? MONTHLY_NET_SALES_TARGET['2025-12']! : MONTHLY_NET_SALES_TARGET[month]!;
  return applyRateBps(base, month === '2026-12' ? BPS.decemberGrowth : BPS.growth);
}

export interface BudgetLineSeed {
  account: AccountCode;
  month: string;
  amountCents: number;
}

export function budgetLines(): BudgetLineSeed[] {
  const depreciation = assetSeeds.reduce((s, a) => s + monthDepreciation(depreciable(a), depreciable(a).startMonth, { postedCents: 0, monthsPosted: 0 }), 0);
  const lines: BudgetLineSeed[] = [];
  const add = (account: AccountCode, month: string, amountCents: number) => lines.push({ account, month, amountCents });

  for (const month of MONTHS) {
    const m = Number(month.slice(5));
    const revenue = revenueTarget(month);
    const retailBps = m === 12 ? BPS.decemberRetail : BPS.retail;
    const retail = applyRateBps(revenue, retailBps);
    const food = applyRateBps(revenue, BPS.food);

    // Revenue targets
    add('4000', month, revenue - retail - food);
    add('4010', month, food);
    add('4020', month, retail);

    // Cost of goods at planned ratios
    add('5000', month, applyRateBps(revenue, BPS.coffee));
    add('5010', month, applyRateBps(revenue, BPS.dairy));
    add('5020', month, applyRateBps(revenue, BPS.foodCogs));
    add('5030', month, applyRateBps(revenue, BPS.packaging));
    add('5040', month, applyRateBps(revenue, BPS.syrups));

    // Payroll: planned staffing; employer taxes heavier early in the year (FUTA/SUTA wage bases)
    const wages = m <= 5 ? 13_800_00 : 14_300_00;
    add('6000', month, wages);
    add('6010', month, applyRateBps(wages, m <= 3 ? 900 : 790));

    // Occupancy
    add('6100', month, m <= 2 ? 4_250_00 : 4_377_50);
    add('6110', month, 1_180_00);
    add('6200', month, (ELECTRIC_BY_MONTH[m]! + WATER_GAS_BY_MONTH[m]!) * 100);
    add('6210', month, 129_00);

    // Operating
    add('6300', month, 395_00);
    add('6400', month, m % 3 === 0 ? 385_00 + 150_00 : 150_00); // PM quarters + small repairs allowance
    add('6410', month, 270_00);
    add('6500', month, m >= 11 ? 900_00 : 450_00);
    add('6600', month, m === 3 ? 475_00 + 1_500_00 : 475_00); // tax prep in March
    add('6700', month, applyRateBps(revenue, BPS.merchantFees));
    add('6710', month, 175_00);
    add('6720', month, 18_00);
    add('6800', month, m === 5 ? 935_00 : 0);
    add('6900', month, depreciation);
    add('6960', month, 75_00);
    add('7000', month, 860_00);
  }
  return lines.filter((l) => l.amountCents > 0);
}
