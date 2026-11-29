import type { AccountCode } from '../chartOfAccounts';
import { AS_OF, COGS_RATIOS, DAIRY_PRICE_INCREASE, DAIRY_PRICE_INCREASE_DATE } from '../constants';
import { addDays, daysBetween, monthKey, monthsBetween, type IsoDay } from '../dates';
import type { Random } from '../random';
import { billedTotal, buildOrderLines, PO_START, PO_VENDORS } from '../catalog';
import type { BillBook } from './bills';
import { expectedNetSales, priceIndex } from './sales';

export type CogsCategory = keyof typeof COGS_RATIOS;

export const COGS_ACCOUNTS: Record<CogsCategory, AccountCode> = {
  coffee: '5000',
  dairy: '5010',
  food: '5020',
  packaging: '5030',
  beverageSupplies: '5040',
};

/** Cost of goods per dollar of net sales on a given day (menu and supplier prices applied). */
export function cogsRatio(category: CogsCategory, day: IsoDay): number {
  const supplier = category === 'dairy' && day >= DAIRY_PRICE_INCREASE_DATE ? DAIRY_PRICE_INCREASE : 1;
  return (COGS_RATIOS[category] * supplier) / priceIndex(day);
}

const months = (from: string, to = monthKey(AS_OF)) => monthsBetween(from, to);
const day = (month: string, dd: number) => `${month}-${String(dd).padStart(2, '0')}`;
const dollars = (n: number) => Math.round(n * 100);

// ── Inventory purchasing ────────────────────────────────────────────────

interface Supplier {
  vendor: string;
  category: CogsCategory;
  firstOrder: IsoDay;
  everyDays: number;
  label: string;
}

const SUPPLIERS: Supplier[] = [
  { vendor: 'roaster', category: 'coffee', firstOrder: '2025-06-10', everyDays: 7, label: 'Weekly coffee & tea order' },
  { vendor: 'dairy', category: 'dairy', firstOrder: '2025-06-09', everyDays: 7, label: 'Weekly dairy statement' },
  { vendor: 'bakery', category: 'food', firstOrder: '2025-06-09', everyDays: 7, label: 'Weekly pastry & food statement' },
  { vendor: 'packaging', category: 'packaging', firstOrder: '2025-06-23', everyDays: 21, label: 'Cups, lids and to-go packaging' },
  { vendor: 'syrups', category: 'beverageSupplies', firstOrder: '2025-06-16', everyDays: 14, label: 'Syrups, sauces and concentrates' },
];

/** Expected consumption for `days` starting at `from`, used to size an order. */
function expectedUsage(category: CogsCategory, from: IsoDay, days: number): number {
  return daysBetween(from, addDays(from, days - 1)).reduce((s, d) => s + expectedNetSales(d) * cogsRatio(category, d), 0);
}

function simulatePurchasing(bills: BillBook, rng: Random) {
  // Opening stock delivered the week before soft open: ~10 days of usage.
  for (const s of SUPPLIERS) {
    bills.add({
      vendor: s.vendor, issueDate: '2025-06-02', account: '1200',
      amountCents: Math.round(expectedUsage(s.category, '2025-06-05', Math.max(10, s.everyDays))),
      description: 'Opening inventory order',
    });
  }
  for (const s of SUPPLIERS) {
    for (let d = s.firstOrder; d <= AS_OF; d = addDays(d, s.everyDays)) {
      const usage = expectedUsage(s.category, d, s.everyDays);
      const value = Math.round(rng.jitter(usage, 0.06));
      // From PO_START the order is itemized against the vendor catalog, so the bill can be matched to a PO.
      const lines = d >= PO_START && (PO_VENDORS as readonly string[]).includes(s.vendor) ? buildOrderLines(s.vendor, value, d) : undefined;
      bills.add({
        vendor: s.vendor, issueDate: d, account: '1200', lines,
        amountCents: lines ? billedTotal(lines) : value,
        description: s.vendor === 'dairy' && d >= DAIRY_PRICE_INCREASE_DATE ? `${s.label} (new price list)` : s.label,
      });
    }
  }
}

// ── Occupancy, utilities and services ───────────────────────────────────

/** Monthly electric cost by usage month (Dallas summers drive A/C load). */
export const ELECTRIC_BY_MONTH: Record<number, number> = {
  1: 990, 2: 940, 3: 860, 4: 910, 5: 1080, 6: 1290, 7: 1420, 8: 1460, 9: 1240, 10: 960, 11: 880, 12: 930,
};
export const WATER_GAS_BY_MONTH: Record<number, number> = {
  1: 345, 2: 320, 3: 285, 4: 260, 5: 245, 6: 240, 7: 250, 8: 255, 9: 245, 10: 260, 11: 290, 12: 315,
};

function simulateOccupancy(bills: BillBook, rng: Random) {
  for (const m of months('2025-03')) {
    const rentOn = day(m, 1);
    // Base rent abated during buildout (Mar–May 2025); 3% escalation each March.
    if (m >= '2025-06') {
      const base = m >= '2026-03' ? 4_377_50 : 4_250_00;
      bills.add({ vendor: 'landlord', issueDate: rentOn, amountCents: base, account: '6100', description: `Base rent – ${m}` });
    }
    const nnn = m >= '2026-01' ? 1_180_00 : 1_125_00;
    bills.add({ vendor: 'landlord', issueDate: rentOn, amountCents: nnn, account: '6110', description: `NNN estimate – ${m}` });
  }
  bills.add({
    vendor: 'landlord', issueDate: '2026-03-16', amountCents: 1_340_00, account: '6110',
    description: '2025 CAM/NNN reconciliation – property tax reassessment true-up',
  });

  // Utilities billed early the following month.
  for (const m of months('2025-04')) {
    const usageMonth = Number(m.slice(5));
    const construction = m < '2025-06';
    const electric = construction ? (m === '2025-04' ? 380 : 520) : ELECTRIC_BY_MONTH[usageMonth]!;
    const waterGas = construction ? 95 : WATER_GAS_BY_MONTH[usageMonth]!;
    const next = monthKey(addDays(day(m, 28), 7));
    bills.add({
      vendor: 'electric', issueDate: day(next, 6), amountCents: dollars(rng.jitter(electric, 0.05)),
      account: '6200', description: `Electric service – ${m}`,
    });
    bills.add({
      vendor: 'waterGas', issueDate: day(next, 9), amountCents: dollars(rng.jitter(waterGas, 0.06)),
      account: '6200', description: `Water, sewer and gas – ${m}`,
    });
    bills.add({ vendor: 'internet', issueDate: day(m, 15), amountCents: 129_00, account: '6210', description: `Business fiber – ${m}` });
  }

  for (const m of months('2025-05')) {
    bills.add({ vendor: 'pos', issueDate: day(m, 15), amountCents: 129_00, account: '6710', description: `POS software subscription – ${m}` });
  }
}

function simulateServices(bills: BillBook, rng: Random) {
  // Insurance: 2025 short-term policy prepaid (amortized in closing.ts); 2026 policy in monthly installments.
  bills.add({
    vendor: 'insurance', issueDate: '2025-04-25', amountCents: 3_040_00, account: '1300', payOn: '2025-04-28',
    description: "Business owner's policy 5/1/2025 – 12/31/2025 (paid in full)",
  });
  for (const m of months('2026-01')) {
    bills.add({ vendor: 'insurance', issueDate: day(m, 1), amountCents: 395_00, account: '6300', description: `2026 BOP installment – ${m}` });
  }

  // Bookkeeping: billed on the 3rd for the prior month.
  for (const m of months('2025-03')) {
    const amount = m <= '2025-06' ? 250_00 : 475_00;
    bills.add({ vendor: 'accountant', issueDate: day(m, 3), amountCents: amount, account: '6600', description: `Monthly bookkeeping & payroll filings – prior month` });
  }
  bills.add({
    vendor: 'accountant', issueDate: '2026-03-24', amountCents: 1_850_00, account: '6600',
    description: '2025 tax preparation (Schedule C, Texas franchise no-tax-due report)',
  });

  // Cleaning supplies monthly.
  for (const m of months('2025-05')) {
    const amount = m === '2025-05' ? 640 : rng.between(235, 305);
    bills.add({ vendor: 'cleaning', issueDate: day(m, 14), amountCents: dollars(amount), account: '6410', description: 'Janitorial and sanitation supplies' });
  }

  // Marketing: monthly retainer, holiday push, paused Jan–Feb 2026 to save cash.
  for (const m of months('2025-07')) {
    if (m === '2026-01' || m === '2026-02') continue;
    const holiday = m.endsWith('-11') || m.endsWith('-12');
    const amount = holiday ? 900_00 : m === '2026-09' ? 1_100_00 : 450_00;
    const description = holiday ? 'Social retainer + holiday gift-bag campaign' : m === '2026-09' ? 'Social retainer + catering launch' : 'Social media retainer';
    bills.add({ vendor: 'marketing', issueDate: day(m, 1), amountCents: amount, account: '6500', description });
  }

  // Equipment maintenance: quarterly PM plus repairs.
  for (const m of ['2025-09', '2025-12', '2026-03', '2026-06', '2026-09']) {
    bills.add({ vendor: 'espressoService', issueDate: day(m, 2), amountCents: 385_00, account: '6400', description: 'Quarterly preventive maintenance – espresso & grinders' });
  }
  bills.add({ vendor: 'espressoService', issueDate: '2025-10-21', amountCents: 265_00, account: '6400', description: 'Grinder burr set replacement (EQ-003)' });
  bills.add({
    vendor: 'espressoService', issueDate: '2026-01-13', amountCents: 2_840_00, account: '6400', payOn: '2026-02-16',
    description: 'EMERGENCY: boiler heating element and rotary pump replacement (EQ-001), after-hours call-out',
  });
  bills.add({
    vendor: 'espressoService', issueDate: '2026-08-11', amountCents: 1_385_00, account: '6400',
    description: 'Ice machine compressor replacement (RF-005), out of warranty',
  });
}

/** Posts every vendor bill for the 18-month history. */
export function simulateExpenses(bills: BillBook, rng: Random) {
  simulatePurchasing(bills, rng);
  simulateOccupancy(bills, rng);
  simulateServices(bills, rng);
}
