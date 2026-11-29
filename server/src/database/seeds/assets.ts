import type { AssetCategory, AssetCondition, AssetStatus } from '@ember/shared';
import type { AccountCode } from './chartOfAccounts';
import type { IsoDay } from './dates';
import { straightLineThrough, type DepreciableAsset } from '../../services/assets/depreciationMath';

export interface AssetSeed {
  assetTag: string;
  name: string;
  category: AssetCategory;
  make?: string;
  model?: string;
  serialNumber?: string;
  location: string;
  purchaseDate: IsoDay;
  costCents: number;
  salvageCents?: number;
  usefulLifeMonths: number;
  condition: AssetCondition;
  status?: AssetStatus;
  warrantyMonths?: number;
  notes?: string;
  /** Fixed-asset ledger account. */
  account: AccountCode;
  vendor?: string;
  /** Purchased through equipment financing instead of cash. */
  financedBy?: 'equipment';
  /** Purchase lot: assets in the same lot share one vendor bill. */
  lot?: string;
}

export const IN_SERVICE_DATE: IsoDay = '2025-06-01';

/** Remaining lease term at opening (Jun 2025 → Feb 2035). */
const LEASE_MONTHS = 117;

/** Makes and models are fictional. */
export const assetSeeds: AssetSeed[] = [
  // ── Financed espresso package (Summit Equipment Finance) ─────────────
  {
    assetTag: 'EQ-001', name: 'Espresso machine, 3-group', category: 'ESPRESSO_EQUIPMENT',
    make: 'Corvo', model: 'Strada 3AV', serialNumber: 'CV3-24-08817', location: 'Front bar',
    purchaseDate: '2025-05-02', costCents: 17_400_00, salvageCents: 1_500_00, usefulLifeMonths: 84,
    condition: 'GOOD', warrantyMonths: 24, account: '1500', financedBy: 'equipment',
    notes: 'Boiler heating element and pump replaced Jan 2026 after failure during morning rush.',
  },
  {
    assetTag: 'EQ-002', name: 'Espresso grinder (house)', category: 'GRINDER', make: 'Fennek',
    model: 'K80 Pro', serialNumber: 'FK80-55120', location: 'Front bar', purchaseDate: '2025-05-02',
    costCents: 2_300_00, usefulLifeMonths: 60, condition: 'GOOD', warrantyMonths: 12, account: '1500',
    financedBy: 'equipment',
  },
  {
    assetTag: 'EQ-003', name: 'Espresso grinder (guest/single origin)', category: 'GRINDER', make: 'Fennek',
    model: 'K80 Pro', serialNumber: 'FK80-55121', location: 'Front bar', purchaseDate: '2025-05-02',
    costCents: 2_300_00, usefulLifeMonths: 60, condition: 'GOOD', warrantyMonths: 12, account: '1500',
    financedBy: 'equipment', notes: 'Burr set replaced Oct 2025.',
  },
  // ── Bar equipment (cash) ─────────────────────────────────────────────
  {
    assetTag: 'EQ-004', name: 'Espresso machine, 1-group (backup/training)', category: 'ESPRESSO_EQUIPMENT',
    make: 'Corvo', model: 'Lina 1', serialNumber: 'CV1-24-01942', location: 'Back bar', purchaseDate: '2025-05-14',
    costCents: 3_900_00, usefulLifeMonths: 84, condition: 'EXCELLENT', warrantyMonths: 12, account: '1500',
    vendor: 'restaurantSupply', lot: 'bar',
  },
  {
    assetTag: 'EQ-005', name: 'Bulk coffee grinder', category: 'GRINDER', make: 'Brewline', model: 'BG-3',
    location: 'Back bar', purchaseDate: '2025-05-14', costCents: 1_650_00, usefulLifeMonths: 60,
    condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'bar',
  },
  {
    assetTag: 'EQ-006', name: 'Single-dose grinder (decaf)', category: 'GRINDER', make: 'Fennek', model: 'S64',
    location: 'Front bar', purchaseDate: '2025-05-14', costCents: 1_250_00, usefulLifeMonths: 60,
    condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'bar',
  },
  {
    assetTag: 'EQ-007', name: 'Batch brewer, dual 1.5 gal', category: 'BREWING_EQUIPMENT', make: 'Brewline',
    model: 'Twin 15', location: 'Back bar', purchaseDate: '2025-05-14', costCents: 2_450_00,
    usefulLifeMonths: 60, condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'bar',
  },
  {
    assetTag: 'EQ-008', name: 'Hot water tower', category: 'BREWING_EQUIPMENT', make: 'Brewline', model: 'HW-5',
    location: 'Back bar', purchaseDate: '2025-05-14', costCents: 780_00, usefulLifeMonths: 60,
    condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'bar',
  },
  {
    assetTag: 'EQ-009', name: 'Water filtration & softening system', category: 'BREWING_EQUIPMENT',
    make: 'ClearFlow', model: 'RO-600', location: 'Back of house', purchaseDate: '2025-05-14',
    costCents: 1_850_00, usefulLifeMonths: 60, condition: 'GOOD', account: '1500',
    vendor: 'restaurantSupply', lot: 'bar',
  },
  // ── Refrigeration & dish (cash) ──────────────────────────────────────
  {
    assetTag: 'RF-001', name: 'Reach-in refrigerator, 2-door', category: 'REFRIGERATION', make: 'Polarline',
    model: 'R2-49', location: 'Back of house', purchaseDate: '2025-05-16', costCents: 4_650_00,
    usefulLifeMonths: 84, condition: 'GOOD', warrantyMonths: 36, account: '1500',
    vendor: 'restaurantSupply', lot: 'refrigeration',
  },
  {
    assetTag: 'RF-002', name: 'Under-counter bar refrigerator', category: 'REFRIGERATION', make: 'Polarline',
    model: 'UC-48', location: 'Front bar', purchaseDate: '2025-05-16', costCents: 2_150_00,
    usefulLifeMonths: 84, condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'refrigeration',
  },
  {
    assetTag: 'RF-003', name: 'Under-counter bar refrigerator', category: 'REFRIGERATION', make: 'Polarline',
    model: 'UC-48', location: 'Front bar', purchaseDate: '2025-05-16', costCents: 2_150_00,
    usefulLifeMonths: 84, condition: 'FAIR', account: '1500', vendor: 'restaurantSupply', lot: 'refrigeration',
    notes: 'Door gasket worn; runs warm on hot afternoons.',
  },
  {
    assetTag: 'RF-004', name: 'Reach-in freezer, 1-door', category: 'FREEZER', make: 'Polarline',
    model: 'F1-23', location: 'Back of house', purchaseDate: '2025-05-16', costCents: 3_050_00,
    usefulLifeMonths: 84, condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'refrigeration',
  },
  {
    assetTag: 'RF-005', name: 'Ice machine, 400 lb with bin', category: 'REFRIGERATION', make: 'Glacier',
    model: 'GX-400', location: 'Back of house', purchaseDate: '2025-05-16', costCents: 4_850_00,
    usefulLifeMonths: 84, condition: 'FAIR', warrantyMonths: 12, account: '1500',
    vendor: 'restaurantSupply', lot: 'refrigeration',
    notes: 'Compressor failed Aug 2026 (out of warranty). Repaired; monitor during summer.',
  },
  {
    assetTag: 'RF-006', name: 'Refrigerated pastry display case', category: 'REFRIGERATION', make: 'Polarline',
    model: 'DC-48C', location: 'Front counter', purchaseDate: '2025-05-16', costCents: 5_600_00,
    usefulLifeMonths: 84, condition: 'GOOD', account: '1500', vendor: 'restaurantSupply', lot: 'refrigeration',
  },
  {
    assetTag: 'DW-001', name: 'High-temp undercounter dishwasher', category: 'DISHWASHING', make: 'Steamline',
    model: 'HT-24', location: 'Dish area', purchaseDate: '2025-05-16', costCents: 6_400_00,
    usefulLifeMonths: 84, condition: 'GOOD', warrantyMonths: 12, account: '1500',
    vendor: 'restaurantSupply', lot: 'refrigeration',
  },
  // ── Furniture & fixtures (cash) ──────────────────────────────────────
  {
    assetTag: 'FF-001', name: 'Dining tables (14) and chairs (40)', category: 'FURNITURE', location: 'Dining room',
    purchaseDate: '2025-05-21', costCents: 9_800_00, usefulLifeMonths: 84, condition: 'GOOD', account: '1510',
    vendor: 'restaurantSupply', lot: 'furniture',
  },
  {
    assetTag: 'FF-002', name: 'Patio furniture set', category: 'FURNITURE', location: 'Patio',
    purchaseDate: '2025-05-21', costCents: 3_600_00, usefulLifeMonths: 60, condition: 'FAIR', account: '1510',
    vendor: 'restaurantSupply', lot: 'furniture', notes: 'Sun fading on umbrellas.',
  },
  {
    assetTag: 'FF-003', name: 'Lounge seating and bar stools', category: 'FURNITURE', location: 'Dining room',
    purchaseDate: '2025-05-21', costCents: 4_200_00, usefulLifeMonths: 84, condition: 'GOOD', account: '1510',
    vendor: 'restaurantSupply', lot: 'furniture',
  },
  {
    assetTag: 'FF-004', name: 'Exterior blade sign (illuminated)', category: 'OTHER', location: 'Storefront',
    purchaseDate: '2025-05-21', costCents: 2_800_00, usefulLifeMonths: 84, condition: 'EXCELLENT',
    account: '1510', vendor: 'restaurantSupply', lot: 'furniture',
  },
  // ── Technology & security (cash) ─────────────────────────────────────
  {
    assetTag: 'IT-001', name: 'POS terminals (2) with card readers and printers', category: 'POS',
    make: 'Brightpay', model: 'Counter Duo', location: 'Front counter', purchaseDate: '2025-05-23',
    costCents: 2_350_00, usefulLifeMonths: 36, condition: 'GOOD', warrantyMonths: 19, account: '1520', lot: 'tech',
  },
  {
    assetTag: 'IT-002', name: 'Office laptop', category: 'COMPUTER', make: 'Northbook', model: 'Air 14',
    serialNumber: 'NB14-7731Q', location: 'Office', purchaseDate: '2025-05-23', costCents: 1_350_00,
    usefulLifeMonths: 36, condition: 'GOOD', account: '1520', lot: 'tech',
  },
  {
    assetTag: 'IT-003', name: 'Network gear (router, switch, access points)', category: 'COMPUTER',
    location: 'Office', purchaseDate: '2025-05-23', costCents: 890_00, usefulLifeMonths: 36,
    condition: 'GOOD', account: '1520', lot: 'tech',
  },
  {
    assetTag: 'SC-001', name: 'Security camera system (8 cameras + NVR)', category: 'SECURITY',
    make: 'Sentry', model: 'NVR-8', location: 'Building', purchaseDate: '2025-05-23', costCents: 3_250_00,
    usefulLifeMonths: 60, condition: 'GOOD', account: '1520', lot: 'tech',
  },
  {
    assetTag: 'SC-002', name: 'Alarm and door access control', category: 'SECURITY', make: 'Sentry',
    model: 'AX-2', location: 'Building', purchaseDate: '2025-05-23', costCents: 1_450_00, usefulLifeMonths: 60,
    condition: 'GOOD', account: '1520', lot: 'tech',
  },
  {
    assetTag: 'SC-003', name: 'Floor safe', category: 'SECURITY', location: 'Office', purchaseDate: '2025-05-23',
    costCents: 680_00, usefulLifeMonths: 120, condition: 'EXCELLENT', account: '1510', lot: 'tech',
  },
  // ── Buildout ─────────────────────────────────────────────────────────
  {
    assetTag: 'LH-001', name: 'Leasehold improvements – 2025 buildout', category: 'LEASEHOLD_IMPROVEMENT',
    location: '418 W Davis St, Suite 100', purchaseDate: '2025-05-30', costCents: 68_500_00,
    usefulLifeMonths: LEASE_MONTHS, condition: 'EXCELLENT', account: '1530', vendor: 'contractor',
    notes: 'Bar millwork, plumbing, electrical, grease-free hood, flooring, ADA restroom. Amortized over lease term.',
  },
];

/** The depreciation model shared by the seed and the app (straight-line from the in-service month). */
export const depreciable = (a: AssetSeed): DepreciableAsset => ({
  costCents: a.costCents, salvageCents: a.salvageCents ?? 0, usefulLifeMonths: a.usefulLifeMonths, startMonth: IN_SERVICE_DATE.slice(0, 7),
});

/** Per-asset depreciation for every month through `throughMonth`, keyed by asset tag. */
export function depreciationHistory(throughMonth: string): Map<string, Array<{ month: string; amountCents: number }>> {
  return new Map(assetSeeds.filter((a) => a.status !== 'DISPOSED').map((a) => [a.assetTag, straightLineThrough(depreciable(a), throughMonth)]));
}
