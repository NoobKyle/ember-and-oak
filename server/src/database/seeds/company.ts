import { GRAND_OPENING } from './constants';
import { toDate } from './dates';

/** All details are fictional. EIN uses the never-issued "00" prefix. */
export const companySeed = {
  name: 'Ember & Oak Coffee Co.',
  legalName: 'Ember & Oak Coffee Co., LLC',
  ein: '00-1847392',
  phone: '(214) 555-0142',
  email: 'hello@emberandoak.example',
  website: 'https://emberandoak.example',
  addressLine1: '418 W Davis St',
  addressLine2: 'Suite 100',
  city: 'Dallas',
  state: 'TX',
  postalCode: '75208',
  country: 'US',
  timezone: 'America/Chicago',
  currency: 'USD',
  description:
    'Independent neighborhood coffee house in the Bishop Arts District serving espresso, slow-bar pour-overs, ' +
    'locally baked pastries and whole-bean coffee from Dallas roasters.',
  industry: 'Food and Beverage / Hospitality',
  entityType: 'LLC',
  ownership: 'SINGLE_MEMBER',
  formationState: 'TX',
  formedOn: toDate('2025-01-14'),
  einIssuedOn: toDate('2025-01-21'),
  openedOn: toDate(GRAND_OPENING),
  accountingMethod: 'ACCRUAL',
  fiscalYearStartMonth: 1,
  logoUrl: '/logo.svg',
};

export const userSeeds = [
  { key: 'owner', email: 'tendai@emberandoak.example', firstName: 'Tendai', lastName: 'Moyo', role: 'OWNER' },
  { key: 'asstManager', email: 'wanjiru@emberandoak.example', firstName: 'Wanjiru', lastName: 'Kamau', role: 'MANAGER' },
  { key: 'bookkeeper', email: 'dennis@okafor-lane.example', firstName: 'Dennis', lastName: 'Okafor', role: 'ACCOUNTANT' },
] as const;
export type UserKey = (typeof userSeeds)[number]['key'];

export const departmentSeeds = [
  { code: 'MGMT', name: 'Management', description: 'Ownership, general management, finance and administration' },
  { code: 'BAR', name: 'Coffee Bar', description: 'Espresso bar, brewed coffee, register and guest service' },
  { code: 'OPS', name: 'Operations', description: 'Ordering, receiving, inventory, cleaning and facilities' },
] as const;
export type DepartmentCode = (typeof departmentSeeds)[number]['code'];
