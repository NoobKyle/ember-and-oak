/**
 * Seed data for Ember & Oak Coffee Co. — a fictional single-location
 * independent cafe in the Bishop Arts District, Dallas, TX.
 * All people, vendors and identifiers are fictional.
 */

export const companySeed = {
  name: 'Ember & Oak Coffee Co.',
  legalName: 'Ember & Oak Coffee Company LLC',
  ein: '00-0000000',
  phone: '(214) 555-0142',
  email: 'hello@emberandoak.example',
  website: 'https://emberandoak.example',
  addressLine1: '418 W Davis St',
  addressLine2: 'Suite 100',
  city: 'Dallas',
  state: 'TX',
  postalCode: '75208',
  timezone: 'America/Chicago',
  currency: 'USD',
};

export const userSeeds = [
  { key: 'owner', email: 'owner@emberandoak.example', firstName: 'Avery', lastName: 'Callahan', role: 'OWNER' },
  { key: 'gm', email: 'gm@emberandoak.example', firstName: 'Marisol', lastName: 'Reyes', role: 'MANAGER' },
  { key: 'bookkeeper', email: 'books@emberandoak.example', firstName: 'Dennis', lastName: 'Okafor', role: 'ACCOUNTANT' },
] as const;
export type UserKey = (typeof userSeeds)[number]['key'];

export const departmentSeeds = [
  { code: 'MGMT', name: 'Management', description: 'Ownership, general management and administration' },
  { code: 'FOH', name: 'Front of House', description: 'Register, guest service, dining room and patio' },
  { code: 'BAR', name: 'Coffee Bar', description: 'Espresso, brewed coffee, tea and specialty drinks' },
  { code: 'BOH', name: 'Kitchen & Bakery', description: 'Pastry production, breakfast items and dish' },
] as const;
export type DepartmentCode = (typeof departmentSeeds)[number]['code'];

interface EmployeeSeed {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  preferredName?: string;
  jobTitle: string;
  department: DepartmentCode;
  employmentType: 'FULL_TIME' | 'PART_TIME' | 'SEASONAL';
  payType: 'HOURLY' | 'SALARY';
  /** Hourly rate in cents, or annual salary in cents. */
  payRateCents: number;
  hireDate: string;
  status?: 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED';
  terminationDate?: string;
  userKey?: UserKey;
  managesDepartment?: DepartmentCode;
}

export const employeeSeeds: EmployeeSeed[] = [
  {
    employeeNumber: 'EO-1001', firstName: 'Marisol', lastName: 'Reyes', jobTitle: 'General Manager',
    department: 'MGMT', employmentType: 'FULL_TIME', payType: 'SALARY', payRateCents: 5_800_000,
    hireDate: '2021-03-01', userKey: 'gm', managesDepartment: 'MGMT',
  },
  {
    employeeNumber: 'EO-1002', firstName: 'Jordan', lastName: 'Whitaker', jobTitle: 'Head Barista',
    department: 'BAR', employmentType: 'FULL_TIME', payType: 'HOURLY', payRateCents: 1_850,
    hireDate: '2021-04-12', managesDepartment: 'BAR',
  },
  {
    employeeNumber: 'EO-1003', firstName: 'Priya', lastName: 'Natarajan', jobTitle: 'Shift Lead',
    department: 'FOH', employmentType: 'FULL_TIME', payType: 'HOURLY', payRateCents: 1_700,
    hireDate: '2022-01-10', managesDepartment: 'FOH',
  },
  {
    employeeNumber: 'EO-1004', firstName: 'Samuel', lastName: 'Ortiz', preferredName: 'Sam', jobTitle: 'Lead Baker',
    department: 'BOH', employmentType: 'FULL_TIME', payType: 'HOURLY', payRateCents: 1_900,
    hireDate: '2021-03-15', managesDepartment: 'BOH',
  },
  {
    employeeNumber: 'EO-1005', firstName: 'Kayla', lastName: 'Brooks', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_400,
    hireDate: '2023-06-05',
  },
  {
    employeeNumber: 'EO-1006', firstName: 'Diego', lastName: 'Hernández', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_350,
    hireDate: '2024-02-19',
  },
  {
    employeeNumber: 'EO-1007', firstName: 'Tessa', lastName: 'Lindqvist', jobTitle: 'Cashier',
    department: 'FOH', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_300,
    hireDate: '2024-08-26',
  },
  {
    employeeNumber: 'EO-1008', firstName: 'Malik', lastName: 'Johnson', jobTitle: 'Prep Cook',
    department: 'BOH', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_450,
    hireDate: '2023-10-02',
  },
  {
    employeeNumber: 'EO-1009', firstName: 'Hannah', lastName: 'Cho', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_350,
    hireDate: '2025-05-12', status: 'ON_LEAVE',
  },
  {
    employeeNumber: 'EO-1010', firstName: 'Luis', lastName: 'Mendoza', jobTitle: 'Dishwasher',
    department: 'BOH', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 1_250,
    hireDate: '2025-09-08',
  },
  {
    employeeNumber: 'EO-1011', firstName: 'Brianna', lastName: 'Foster', jobTitle: 'Seasonal Barista',
    department: 'BAR', employmentType: 'SEASONAL', payType: 'HOURLY', payRateCents: 1_300,
    hireDate: '2024-11-18', status: 'TERMINATED', terminationDate: '2025-01-10',
  },
];

export const vendorSeeds = [
  {
    name: 'Trinity River Roasters', category: 'COFFEE_ROASTER', contactName: 'Elena Park',
    email: 'wholesale@trinityriverroasters.example', phone: '(214) 555-0188',
    addressLine1: '2200 Irving Blvd', city: 'Dallas', state: 'TX', postalCode: '75207',
    paymentTerms: 'NET_15', accountNumber: 'TRR-0457',
    notes: 'Primary espresso and drip supplier. Weekly delivery Tuesdays.',
  },
  {
    name: 'Lone Star Dairy Co-op', category: 'DAIRY', contactName: 'Walt Simmons',
    email: 'orders@lonestardairy.example', phone: '(972) 555-0119',
    city: 'Sulphur Springs', state: 'TX', postalCode: '75482',
    paymentTerms: 'NET_30', accountNumber: 'LSD-22891',
    notes: 'Whole, 2%, half & half, heavy cream. Delivery Mon/Wed/Fri.',
  },
  {
    name: 'Oak Cliff Flour & Grain', category: 'BAKERY', contactName: 'Rosa Delgado',
    email: 'rosa@oakclifflour.example', phone: '(214) 555-0163',
    city: 'Dallas', state: 'TX', postalCode: '75208',
    paymentTerms: 'NET_30', accountNumber: 'OCF-118',
    notes: 'Flour, butter, sugar and baking staples.',
  },
  {
    name: 'GreenCup Packaging Supply', category: 'PACKAGING', contactName: 'Tyler Nguyen',
    email: 'sales@greencup.example', phone: '(469) 555-0175',
    city: 'Garland', state: 'TX', postalCode: '75041',
    paymentTerms: 'NET_30', accountNumber: 'GCP-90312',
    notes: 'Compostable cups, lids, sleeves and pastry bags.',
  },
  {
    name: 'Metroplex Espresso Service', category: 'EQUIPMENT', contactName: 'Greg Halvorsen',
    email: 'service@metroplexespresso.example', phone: '(214) 555-0134',
    city: 'Dallas', state: 'TX', postalCode: '75235',
    paymentTerms: 'DUE_ON_RECEIPT',
    notes: 'Quarterly preventive maintenance on espresso machine and grinders.',
  },
  {
    name: 'North Texas Power & Light', category: 'UTILITIES',
    email: 'billing@ntpl.example', phone: '(800) 555-0101',
    paymentTerms: 'AUTOPAY', accountNumber: 'NTPL-5531-0098',
    notes: 'Electric service. Autopay on the 18th.',
  },
] as const;

export const documentSeeds = [
  {
    title: 'Dallas Food Establishment Permit', category: 'PERMIT',
    description: 'City of Dallas retail food establishment permit (annual).',
    fileName: 'food-establishment-permit-2026.pdf', issuedAt: '2026-01-15', expiresAt: '2027-01-14',
  },
  {
    title: 'Certificate of Occupancy', category: 'LICENSE',
    description: 'Certificate of occupancy for 418 W Davis St, Suite 100.',
    fileName: 'certificate-of-occupancy.pdf', issuedAt: '2021-02-22',
  },
  {
    title: 'General Liability Insurance Policy', category: 'INSURANCE',
    description: 'General liability coverage, annual term.',
    fileName: 'general-liability-policy-2026.pdf', issuedAt: '2026-03-01', expiresAt: '2027-02-28',
  },
  {
    title: 'Wholesale Coffee Supply Agreement', category: 'CONTRACT',
    description: 'Pricing and delivery terms with Trinity River Roasters.',
    fileName: 'trinity-river-supply-agreement.pdf', issuedAt: '2025-07-01', expiresAt: '2026-12-31',
    vendorName: 'Trinity River Roasters',
  },
  {
    title: 'Employee Handbook', category: 'POLICY',
    description: 'Current staff handbook and conduct policies.',
    fileName: 'employee-handbook-v3.pdf', issuedAt: '2025-01-06',
  },
] as const;
