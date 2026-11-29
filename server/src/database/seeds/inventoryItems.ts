import type { InventoryCategory } from '@ember/shared';
import type { CogsCategory } from './simulate/expenses';

export interface LocationSeed {
  code: string;
  name: string;
  type: 'DRY' | 'REFRIGERATED' | 'FROZEN' | 'BAR' | 'RETAIL' | 'JANITORIAL';
}

export const LOCATIONS: LocationSeed[] = [
  { code: 'DRY', name: 'Dry storage (back room)', type: 'DRY' },
  { code: 'WALKIN', name: 'Back-of-house reach-in', type: 'REFRIGERATED' },
  { code: 'BARFRIDGE', name: 'Bar under-counter fridges', type: 'REFRIGERATED' },
  { code: 'FREEZER', name: 'Reach-in freezer', type: 'FROZEN' },
  { code: 'BAR', name: 'Front bar', type: 'BAR' },
  { code: 'RETAIL', name: 'Retail shelf', type: 'RETAIL' },
  { code: 'JAN', name: 'Janitorial closet', type: 'JANITORIAL' },
];

export interface InventoryItemSeed {
  sku: string;
  name: string;
  category: InventoryCategory;
  /** COGS bucket relieved on use; null for expensed supplies. */
  cogs: CogsCategory | null;
  vendor: string;
  unit: string;
  /** Stock units per purchase unit. */
  packSize: number;
  location: string;
  shelfLifeDays?: number;
  /** Where usage is drawn from first, when not the receiving location. */
  sellFrom?: string;
  reorderPoint: number;
  parLevel: number;
  /** Expensed supplies: weekly usage and purchase price (no catalog on the vendor bill). */
  expensed?: { weeklyUsage: number[]; unitPriceCents: number; purchaseUnit: string };
}

const coffee = (sku: string, name: string, unit: string, pack: number, loc: string, rp: number, par: number): InventoryItemSeed =>
  ({ sku, name, category: 'COFFEE_TEA', cogs: 'coffee', vendor: 'roaster', unit, packSize: pack, location: loc, reorderPoint: rp, parLevel: par });
const dairy = (sku: string, name: string, unit: string, life: number, loc: string, rp: number, par: number): InventoryItemSeed =>
  ({ sku, name, category: 'DAIRY', cogs: 'dairy', vendor: 'dairy', unit, packSize: 1, location: loc, shelfLifeDays: life, reorderPoint: rp, parLevel: par });
const food = (sku: string, name: string, loc: string, rp: number, par: number): InventoryItemSeed =>
  ({ sku, name, category: 'FOOD', cogs: 'food', vendor: 'bakery', unit: 'each', packSize: 12, location: loc, reorderPoint: rp, parLevel: par });
const pack = (sku: string, name: string, size: number, rp: number, par: number): InventoryItemSeed =>
  ({ sku, name, category: 'PACKAGING', cogs: 'packaging', vendor: 'packaging', unit: 'each', packSize: size, location: 'DRY', reorderPoint: rp, parLevel: par });
const syrup = (sku: string, name: string, unit: string, rp: number, par: number): InventoryItemSeed =>
  ({ sku, name, category: 'BEVERAGE_SUPPLIES', cogs: 'beverageSupplies', vendor: 'syrups', unit, packSize: 1, location: 'DRY', reorderPoint: rp, parLevel: par });
const clean = (sku: string, name: string, unit: string, rp: number, par: number, weeklyUsage: number[], unitPriceCents: number): InventoryItemSeed =>
  ({ sku, name, category: 'CLEANING', cogs: null, vendor: 'cleaning', unit, packSize: 1, location: 'JAN', reorderPoint: rp, parLevel: par, expensed: { weeklyUsage, unitPriceCents, purchaseUnit: unit } });

/**
 * Stocked items. SKUs match the vendor catalogs so PO receipts land in stock.
 * Reorder points cover the supplier lead time plus a safety margin; par is a full order cycle on top.
 */
export const INVENTORY_ITEMS: InventoryItemSeed[] = [
  coffee('ESP-5LB', 'House espresso blend', 'lb', 5, 'DRY', 40, 120),
  coffee('DRIP-5LB', 'Trinity drip roast', 'lb', 5, 'DRY', 15, 60),
  { ...coffee('RTL-12OZ', 'Retail whole bean, 12 oz bag', 'bag', 1, 'DRY', 10, 36), sellFrom: 'RETAIL' },
  coffee('TEA-1LB', 'Loose-leaf tea', 'tin', 1, 'DRY', 2, 6),
  dairy('WHL-GAL', 'Whole milk', 'gallon', 14, 'WALKIN', 25, 110),
  dairy('OAT-HG', 'Oat milk barista, ½ gal', 'carton', 45, 'WALKIN', 15, 70),
  dairy('HH-QT', 'Half & half', 'quart', 14, 'BARFRIDGE', 6, 24),
  dairy('ALM-HG', 'Almond milk, ½ gal', 'carton', 45, 'WALKIN', 6, 24),
  dairy('2PCT-GAL', '2% milk', 'gallon', 14, 'WALKIN', 4, 14),
  food('CRS-DZ', 'Butter croissant', 'BAR', 24, 120),
  food('TACO-DZ', 'Breakfast taco', 'FREEZER', 24, 96),
  food('KOL-DZ', 'Sausage & cheese kolache', 'FREEZER', 24, 96),
  food('SCN-DZ', 'Seasonal scone', 'BAR', 12, 72),
  food('MUF-DZ', 'Blueberry muffin', 'BAR', 12, 60),
  pack('CUP12-CS', '12 oz compostable hot cup', 1000, 1500, 5000),
  pack('CUP16-CS', '16 oz compostable hot cup', 1000, 1000, 4000),
  pack('COLD16-CS', '16 oz cold cup', 1000, 1000, 4000),
  pack('LID-CS', 'Sip lid', 1000, 2000, 7000),
  pack('SLV-CS', 'Kraft sleeve', 1300, 1300, 5200),
  pack('NAP-CS', 'Recycled napkin', 6000, 6000, 18000),
  syrup('VAN-750', 'Vanilla syrup, 750 ml', 'bottle', 4, 20),
  syrup('CAR-750', 'Caramel sauce, 750 ml', 'bottle', 4, 14),
  syrup('CHAI-32', 'Chai concentrate, 32 oz', 'carton', 12, 40),
  syrup('MAT-1LB', 'Ceremonial matcha', 'bag', 2, 6),
  clean('SAN-TAB', 'Quat sanitizer tablets (150)', 'bottle', 2, 6, [1, 1, 1, 2], 24_50),
  clean('DEGR-GAL', 'Kitchen degreaser', 'gallon', 1, 4, [1, 0, 1, 0], 16_75),
  clean('DISH-GAL', 'Dish machine detergent', 'gallon', 3, 10, [2, 2, 2, 3], 21_00),
  clean('CAFIZA-20', 'Espresso machine cleaner, 20 oz tub', 'tub', 2, 6, [1, 1, 2, 1], 14_25),
  clean('SOAP-GAL', 'Hand soap refill', 'gallon', 2, 6, [1, 1, 1, 1], 12_90),
];

export const itemBySku = (sku: string) => INVENTORY_ITEMS.find((i) => i.sku === sku);
