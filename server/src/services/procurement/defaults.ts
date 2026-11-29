/** Default GL account (by code) for purchases from each vendor category. */
export const DEFAULT_ACCOUNT_BY_CATEGORY: Record<string, string> = {
  COFFEE: '1200',
  DAIRY: '1200',
  FOOD: '1200',
  PACKAGING: '1200',
  BEVERAGE_SUPPLIES: '1200',
  CLEANING: '6410',
  EQUIPMENT_MAINTENANCE: '6400',
  EQUIPMENT_SUPPLY: '6960',
  UTILITIES: '6200',
  INTERNET: '6210',
  INSURANCE: '6300',
  PROFESSIONAL_SERVICES: '6600',
  MARKETING: '6500',
  SOFTWARE: '6710',
  RENT: '6100',
};

export const defaultAccountCode = (category: string) => DEFAULT_ACCOUNT_BY_CATEGORY[category] ?? '6960';

/** Contract type implied by a vendor's category. */
export function contractTypeFor(category: string): 'SUPPLY' | 'SERVICE' | 'LEASE' | 'UTILITY' | 'INSURANCE' | 'SOFTWARE' {
  if (['COFFEE', 'DAIRY', 'FOOD', 'PACKAGING', 'BEVERAGE_SUPPLIES', 'CLEANING', 'EQUIPMENT_SUPPLY'].includes(category)) return 'SUPPLY';
  if (category === 'RENT') return 'LEASE';
  if (category === 'UTILITIES' || category === 'INTERNET') return 'UTILITY';
  if (category === 'INSURANCE') return 'INSURANCE';
  if (category === 'SOFTWARE') return 'SOFTWARE';
  return 'SERVICE';
}

export const formatPoNumber = (n: number) => `PO-${n}`;
export const formatRequestNumber = (n: number) => `PR-${n}`;
export const formatReceiptNumber = (n: number) => `GR-${n}`;
