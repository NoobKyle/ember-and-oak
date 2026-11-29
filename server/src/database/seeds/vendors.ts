import type { ContractStatus, PaymentTerms, RecordStatus, VendorCategory } from '@ember/shared';
import type { IsoDay } from './dates';

export interface VendorSeed {
  key: string;
  name: string;
  category: VendorCategory;
  contactName?: string;
  email?: string;
  phone?: string;
  website?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  paymentTerms: PaymentTerms;
  accountNumber?: string;
  notes?: string;
  status?: RecordStatus;
  contractStatus: ContractStatus;
  contractStartDate?: IsoDay;
  contractEndDate?: IsoDay;
  /** Prefix used for this vendor's invoice numbers. */
  billPrefix: string;
}

/** All vendors, people and contact details are fictional. */
export const vendorSeeds: VendorSeed[] = [
  {
    key: 'roaster', name: 'Trinity River Roasters', category: 'COFFEE', contactName: 'Elena Park',
    email: 'wholesale@trinityriverroasters.example', phone: '(214) 555-0188',
    addressLine1: '2200 Irving Blvd', city: 'Dallas', state: 'TX', postalCode: '75207',
    paymentTerms: 'NET_15', accountNumber: 'TRR-0457', billPrefix: 'TRR',
    notes: 'House espresso, drip and retail bags; tea. Weekly delivery Tuesdays.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-05-01', contractEndDate: '2027-04-30',
  },
  {
    key: 'dairy', name: 'Lone Star Dairy Co-op', category: 'DAIRY', contactName: 'Walt Simmons',
    email: 'orders@lonestardairy.example', phone: '(903) 555-0119',
    city: 'Sulphur Springs', state: 'TX', postalCode: '75482',
    paymentTerms: 'NET_15', accountNumber: 'LSD-22891', billPrefix: 'LSD',
    notes: 'Whole, 2%, half & half, oat and almond. Mon/Wed/Fri delivery, weekly statement. ' +
      'Raised prices 8% effective March 1, 2026 (feed and fuel costs).',
    contractStatus: 'MONTH_TO_MONTH', contractStartDate: '2025-05-15',
  },
  {
    key: 'bakery', name: 'Oak Cliff Bakehouse', category: 'FOOD', contactName: 'Rosa Delgado',
    email: 'wholesale@oakcliffbakehouse.example', phone: '(214) 555-0163',
    addressLine1: '1109 N Zang Blvd', city: 'Dallas', state: 'TX', postalCode: '75208',
    paymentTerms: 'NET_15', accountNumber: 'OCB-118', billPrefix: 'OCB',
    notes: 'Croissants, scones, kolaches and breakfast tacos delivered daily by 6:15am.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-05-20', contractEndDate: '2027-05-19',
  },
  {
    key: 'syrups', name: 'Bluebonnet Beverage Supply', category: 'BEVERAGE_SUPPLIES', contactName: 'Marcus Lee',
    email: 'orders@bluebonnetbev.example', phone: '(972) 555-0127', city: 'Carrollton', state: 'TX',
    postalCode: '75006', paymentTerms: 'NET_30', accountNumber: 'BBS-4410', billPrefix: 'BBS',
    notes: 'Syrups, sauces, chai concentrate and matcha.', contractStatus: 'NONE',
  },
  {
    key: 'packaging', name: 'GreenCup Packaging Supply', category: 'PACKAGING', contactName: 'Tyler Nguyen',
    email: 'sales@greencup.example', phone: '(469) 555-0175', city: 'Garland', state: 'TX', postalCode: '75041',
    paymentTerms: 'NET_30', accountNumber: 'GCP-90312', billPrefix: 'GCP',
    notes: 'Compostable hot/cold cups, lids, sleeves, pastry bags. Ships every three weeks.',
    contractStatus: 'NONE',
  },
  {
    key: 'cleaning', name: 'Sparkline Janitorial Supply', category: 'CLEANING', contactName: 'Janet Fowler',
    email: 'accounts@sparkline.example', phone: '(214) 555-0192', city: 'Dallas', state: 'TX', postalCode: '75247',
    paymentTerms: 'NET_30', accountNumber: 'SJS-7781', billPrefix: 'SJS',
    notes: 'Sanitizer, espresso machine cleaner, paper goods, trash liners.',
    contractStatus: 'MONTH_TO_MONTH', contractStartDate: '2025-05-15',
  },
  {
    key: 'espressoService', name: 'Metroplex Espresso Service', category: 'EQUIPMENT_MAINTENANCE',
    contactName: 'Greg Halvorsen', email: 'service@metroplexespresso.example', phone: '(214) 555-0134',
    city: 'Dallas', state: 'TX', postalCode: '75235', paymentTerms: 'NET_15', billPrefix: 'MES',
    notes: 'Quarterly preventive maintenance; emergency repair on espresso, grinders and refrigeration.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-06-01', contractEndDate: '2027-05-31',
  },
  {
    key: 'electric', name: 'North Texas Power & Light', category: 'UTILITIES',
    email: 'business@ntpl.example', phone: '(800) 555-0101', paymentTerms: 'AUTOPAY',
    accountNumber: 'NTPL-5531-0098', billPrefix: 'NTPL',
    notes: 'Commercial electric, 24-month fixed rate. Autopay on the 18th.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-04-01', contractEndDate: '2027-03-31',
  },
  {
    key: 'waterGas', name: 'Bluestem Water & Gas Utility', category: 'UTILITIES',
    email: 'billing@bluestemutility.example', phone: '(214) 555-0110', paymentTerms: 'NET_15',
    accountNumber: 'BWG-208-4471', billPrefix: 'BWG', notes: 'Water, sewer and natural gas.',
    contractStatus: 'NONE',
  },
  {
    key: 'internet', name: 'Prairie Fiber Internet', category: 'INTERNET',
    email: 'business@prairiefiber.example', phone: '(888) 555-0145', paymentTerms: 'AUTOPAY',
    accountNumber: 'PFI-30092', billPrefix: 'PFI', notes: '500 Mbps business fiber with static IP and guest Wi-Fi.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-04-15', contractEndDate: '2027-04-14',
  },
  {
    key: 'insurance', name: 'Redbud Mutual Insurance', category: 'INSURANCE', contactName: 'Paula Grant',
    email: 'pgrant@redbudmutual.example', phone: '(972) 555-0166', paymentTerms: 'NET_15',
    accountNumber: 'BOP-TX-118220', billPrefix: 'RMI',
    notes: "Business owner's policy (general liability + property) and workers' comp. " +
      'Policy expires Dec 31, 2026; renewal quote received at +12%.',
    contractStatus: 'PENDING_RENEWAL', contractStartDate: '2026-01-01', contractEndDate: '2026-12-31',
  },
  {
    key: 'accountant', name: 'Okafor & Lane CPAs', category: 'PROFESSIONAL_SERVICES', contactName: 'Dennis Okafor',
    email: 'dennis@okafor-lane.example', phone: '(214) 555-0171',
    addressLine1: '3300 Oak Lawn Ave', city: 'Dallas', state: 'TX', postalCode: '75219',
    paymentTerms: 'NET_30', billPrefix: 'OLC',
    notes: 'Monthly bookkeeping and payroll filings; annual tax preparation.',
    contractStatus: 'MONTH_TO_MONTH', contractStartDate: '2025-01-20',
  },
  {
    key: 'landlord', name: 'Davis Street Properties LLC', category: 'RENT', contactName: 'Howard Benton',
    email: 'leasing@davisstreetprops.example', phone: '(214) 555-0103', paymentTerms: 'DUE_ON_RECEIPT',
    billPrefix: 'DSP',
    notes: '10-year NNN lease, 1,500 sq ft. Base rent abated Mar–May 2025 during buildout; 3% annual escalation.',
    contractStatus: 'ACTIVE', contractStartDate: '2025-03-01', contractEndDate: '2035-02-28',
  },
  {
    key: 'pos', name: 'Brightpay POS', category: 'SOFTWARE', email: 'support@brightpay.example',
    phone: '(888) 555-0177', paymentTerms: 'AUTOPAY', accountNumber: 'BP-MID-662019', billPrefix: 'BP',
    notes: 'POS software subscription and card processing (2.65% + $0.10).',
    contractStatus: 'ACTIVE', contractStartDate: '2025-05-15', contractEndDate: '2027-05-14',
  },
  {
    key: 'marketing', name: 'Lone Star Local Media', category: 'MARKETING', contactName: 'Bree Holloway',
    email: 'bree@lonestarlocal.example', phone: '(214) 555-0185', paymentTerms: 'NET_30', billPrefix: 'LSM',
    notes: 'Social media management, neighborhood print ads and event promotion.',
    contractStatus: 'MONTH_TO_MONTH', contractStartDate: '2025-05-01',
  },
  {
    key: 'restaurantSupply', name: 'Lone Star Restaurant Supply', category: 'EQUIPMENT_SUPPLY',
    contactName: 'Ray Castillo', email: 'sales@lsrestaurantsupply.example', phone: '(214) 555-0138',
    city: 'Dallas', state: 'TX', postalCode: '75212', paymentTerms: 'COD', billPrefix: 'LRS',
    notes: 'Refrigeration, dishwasher, furniture and smallwares for opening.', contractStatus: 'NONE',
  },
  {
    key: 'contractor', name: 'Oak Lawn Build Co.', category: 'CONSTRUCTION', contactName: 'Victor Salas',
    email: 'office@oaklawnbuild.example', phone: '(214) 555-0129', paymentTerms: 'NET_15', billPrefix: 'OLB',
    notes: 'General contractor for 2025 buildout. Job complete.', status: 'INACTIVE',
    contractStatus: 'EXPIRED', contractStartDate: '2025-03-01', contractEndDate: '2025-05-31',
  },
];

export const TERMS_DAYS: Record<PaymentTerms, number> = {
  DUE_ON_RECEIPT: 0,
  COD: 0,
  AUTOPAY: 0,
  NET_7: 7,
  NET_15: 15,
  NET_30: 30,
  NET_45: 45,
};

export const vendorByKey = (key: string): VendorSeed => {
  const v = vendorSeeds.find((x) => x.key === key);
  if (!v) throw new Error(`Unknown vendor key ${key}`);
  return v;
};

/** How each vendor is paid. Checks take a few days to clear the bank. */
export function paymentMethodFor(vendorKey: string): 'ACH' | 'CHECK' {
  const v = vendorByKey(vendorKey);
  if (v.paymentTerms === 'COD' || vendorKey === 'waterGas' || vendorKey === 'contractor') return 'CHECK';
  return 'ACH';
}
