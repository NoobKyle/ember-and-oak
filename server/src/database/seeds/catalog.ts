import type { IsoDay } from './dates';

/** The date the owner started issuing purchase orders to inventory suppliers. */
export const PO_START: IsoDay = '2026-09-01';

/** Vendors that must invoice against a PO (three-way match). */
export const PO_VENDORS = ['roaster', 'dairy', 'bakery', 'packaging', 'syrups'] as const;

export interface CatalogSeed {
  sku: string;
  name: string;
  unit: string;
  unitPriceCents: number;
  /** Share of a typical order's value, used to size simulated orders. */
  share: number;
}

/** Agreed catalog prices (fictional). Dairy reflects the March 2026 price list. */
export const CATALOG: Record<string, CatalogSeed[]> = {
  roaster: [
    { sku: 'ESP-5LB', name: 'House espresso blend, 5 lb', unit: 'bag', unitPriceCents: 62_50, share: 0.55 },
    { sku: 'DRIP-5LB', name: 'Trinity drip roast, 5 lb', unit: 'bag', unitPriceCents: 54_00, share: 0.25 },
    { sku: 'RTL-12OZ', name: 'Retail whole bean, 12 oz', unit: 'bag', unitPriceCents: 9_75, share: 0.12 },
    { sku: 'TEA-1LB', name: 'Loose-leaf tea, 1 lb tin', unit: 'tin', unitPriceCents: 28_00, share: 0.08 },
  ],
  dairy: [
    { sku: 'WHL-GAL', name: 'Whole milk, gallon', unit: 'gallon', unitPriceCents: 4_85, share: 0.5 },
    { sku: 'OAT-HG', name: 'Oat milk barista, ½ gallon', unit: 'carton', unitPriceCents: 3_85, share: 0.25 },
    { sku: 'HH-QT', name: 'Half & half, quart', unit: 'quart', unitPriceCents: 3_20, share: 0.1 },
    { sku: 'ALM-HG', name: 'Almond milk, ½ gallon', unit: 'carton', unitPriceCents: 3_95, share: 0.1 },
    { sku: '2PCT-GAL', name: '2% milk, gallon', unit: 'gallon', unitPriceCents: 4_70, share: 0.05 },
  ],
  bakery: [
    { sku: 'CRS-DZ', name: 'Butter croissants', unit: 'dozen', unitPriceCents: 21_00, share: 0.3 },
    { sku: 'TACO-DZ', name: 'Breakfast tacos', unit: 'dozen', unitPriceCents: 30_00, share: 0.25 },
    { sku: 'KOL-DZ', name: 'Sausage & cheese kolaches', unit: 'dozen', unitPriceCents: 19_50, share: 0.2 },
    { sku: 'SCN-DZ', name: 'Seasonal scones', unit: 'dozen', unitPriceCents: 18_00, share: 0.15 },
    { sku: 'MUF-DZ', name: 'Blueberry muffins', unit: 'dozen', unitPriceCents: 16_50, share: 0.1 },
  ],
  packaging: [
    { sku: 'CUP12-CS', name: '12 oz compostable hot cups (1,000)', unit: 'case', unitPriceCents: 78_00, share: 0.3 },
    { sku: 'CUP16-CS', name: '16 oz compostable hot cups (1,000)', unit: 'case', unitPriceCents: 92_00, share: 0.25 },
    { sku: 'COLD16-CS', name: '16 oz cold cups (1,000)', unit: 'case', unitPriceCents: 88_00, share: 0.2 },
    { sku: 'LID-CS', name: 'Sip lids (1,000)', unit: 'case', unitPriceCents: 41_00, share: 0.15 },
    { sku: 'SLV-CS', name: 'Kraft sleeves (1,300)', unit: 'case', unitPriceCents: 36_00, share: 0.06 },
    { sku: 'NAP-CS', name: 'Recycled napkins (6,000)', unit: 'case', unitPriceCents: 48_00, share: 0.04 },
  ],
  syrups: [
    { sku: 'VAN-750', name: 'Vanilla syrup, 750 ml', unit: 'bottle', unitPriceCents: 8_90, share: 0.3 },
    { sku: 'CAR-750', name: 'Caramel sauce, 750 ml', unit: 'bottle', unitPriceCents: 8_90, share: 0.2 },
    { sku: 'CHAI-32', name: 'Chai concentrate, 32 oz', unit: 'carton', unitPriceCents: 6_40, share: 0.3 },
    { sku: 'MAT-1LB', name: 'Ceremonial matcha, 1 lb', unit: 'bag', unitPriceCents: 34_00, share: 0.2 },
  ],
};

export interface OrderLineSpec {
  sku: string | null;
  description: string;
  unit: string;
  quantity: number;
  /** Agreed (PO) unit price. */
  poUnitCents: number;
  /** Unit price on the vendor's invoice; differs from the PO only for a seeded discrepancy. */
  billedUnitCents: number;
  /** True for a charge that appears on the invoice but not on the PO (e.g. a surcharge). */
  invoiceOnly?: boolean;
}

/** Historical discrepancies the owner reviewed and accepted (keyed by vendor + delivery date). */
export const ACCEPTED_DISCREPANCIES: Record<string, { note: string; apply: (lines: OrderLineSpec[]) => OrderLineSpec[] }> = {
  'dairy:2026-10-12': {
    note: 'Co-op added a one-time fuel surcharge during the October diesel spike; confirmed by phone with Walt, accepted.',
    apply: (lines) => [...lines, { sku: null, description: 'Fuel surcharge (October)', unit: 'each', quantity: 1, poUnitCents: 0, billedUnitCents: 18_00, invoiceOnly: true }],
  },
  'roaster:2026-09-22': {
    note: 'Ethiopia single-origin substituted for the drip roast at a higher price while the Brazil lot was delayed; Tendai approved the substitution.',
    apply: (lines) => lines.map((l) => (l.sku === 'DRIP-5LB' ? { ...l, description: `${l.description} (substituted: Ethiopia Guji)`, billedUnitCents: 58_50 } : l)),
  },
};

/** Sizes an order to `valueCents` of expected usage using whole units at catalog prices. */
export function buildOrderLines(vendorKey: string, valueCents: number, deliveryDate: IsoDay): OrderLineSpec[] {
  const items = CATALOG[vendorKey];
  if (!items) throw new Error(`No catalog for ${vendorKey}`);
  const lines = items.map((i) => ({
    sku: i.sku,
    description: i.name,
    unit: i.unit,
    quantity: Math.max(1, Math.round((valueCents * i.share) / i.unitPriceCents)),
    poUnitCents: i.unitPriceCents,
    billedUnitCents: i.unitPriceCents,
  }));
  const adjust = ACCEPTED_DISCREPANCIES[`${vendorKey}:${deliveryDate}`];
  return adjust ? adjust.apply(lines) : lines;
}

export const billedTotal = (lines: OrderLineSpec[]) => lines.reduce((s, l) => s + l.quantity * l.billedUnitCents, 0);

/** Supplier lead times (order → delivery, days) and the deliveries that arrived late (date → days late). */
export const LEAD_DAYS: Record<string, number> = { roaster: 4, dairy: 2, bakery: 1, packaging: 7, syrups: 5 };
export const LATE_DELIVERIES: Record<string, number> = {
  'packaging:2026-09-28': 3, // carrier missed the Friday route
  'packaging:2026-11-09': 1,
  'syrups:2026-10-19': 2, // matcha back-ordered at the distributor
  'roaster:2026-11-10': 1, // roaster's van in the shop
};
