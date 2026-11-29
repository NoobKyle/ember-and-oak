import type { EmploymentType, PayType } from '@ember/shared';
import type { DepartmentCode, UserKey } from './company';
import type { IsoDay } from './dates';

export interface EmployeeSeed {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  preferredName?: string;
  jobTitle: string;
  department: DepartmentCode;
  employmentType: EmploymentType;
  payType: PayType;
  hireDate: IsoDay;
  phone: string;
  /** Pay history, oldest first. Hourly rate or annual salary, in cents. */
  rates: Array<{ from: IsoDay; cents: number }>;
  /** Typical hours worked per week (hourly staff). */
  weeklyHours: number;
  /** Effective federal income-tax withholding rate (simplified). */
  withholdingRate: number;
  userKey?: UserKey;
  manages?: DepartmentCode;
  lastReviewOn?: IsoDay;
  nextReviewOn?: IsoDay;
}

export const employeeSeeds: EmployeeSeed[] = [
  {
    employeeNumber: 'EO-1001', firstName: 'Tendai', lastName: 'Moyo', jobTitle: 'Owner / General Manager',
    department: 'MGMT', employmentType: 'FULL_TIME', payType: 'OWNER_DRAW', hireDate: '2025-01-14',
    phone: '(214) 555-0150', rates: [{ from: '2025-01-14', cents: 0 }], weeklyHours: 0, withholdingRate: 0,
    userKey: 'owner', manages: 'MGMT',
  },
  {
    employeeNumber: 'EO-1002', firstName: 'Wanjiru', lastName: 'Kamau', jobTitle: 'Assistant Manager',
    department: 'MGMT', employmentType: 'FULL_TIME', payType: 'SALARY', hireDate: '2025-04-21',
    phone: '(214) 555-0151',
    rates: [
      { from: '2025-04-21', cents: 44_000_00 },
      { from: '2026-06-01', cents: 46_000_00 },
    ],
    weeklyHours: 45, withholdingRate: 0.06, userKey: 'asstManager', manages: 'OPS',
    lastReviewOn: '2026-05-20', nextReviewOn: '2027-05-20',
  },
  {
    employeeNumber: 'EO-1003', firstName: 'Kwame', lastName: 'Mensah', jobTitle: 'Shift Supervisor',
    department: 'BAR', employmentType: 'FULL_TIME', payType: 'HOURLY', hireDate: '2025-05-05',
    phone: '(214) 555-0152',
    rates: [
      { from: '2025-05-05', cents: 17_00 },
      { from: '2026-03-02', cents: 18_00 },
    ],
    weeklyHours: 38, withholdingRate: 0.05, manages: 'BAR',
    lastReviewOn: '2026-02-23', nextReviewOn: '2027-02-23',
  },
  {
    employeeNumber: 'EO-1004', firstName: 'Thandiwe', lastName: 'Ndlovu', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', hireDate: '2025-05-19',
    phone: '(214) 555-0153',
    rates: [
      { from: '2025-05-19', cents: 14_00 },
      { from: '2026-03-02', cents: 14_50 },
    ],
    weeklyHours: 26, withholdingRate: 0.03,
    lastReviewOn: '2026-02-23', nextReviewOn: '2027-02-23',
  },
  {
    employeeNumber: 'EO-1005', firstName: 'Amara', lastName: 'Okonkwo', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', hireDate: '2025-05-19',
    phone: '(214) 555-0154', rates: [{ from: '2025-05-19', cents: 14_00 }],
    weeklyHours: 24, withholdingRate: 0.03,
    lastReviewOn: '2026-02-24', nextReviewOn: '2027-02-24',
  },
  {
    employeeNumber: 'EO-1006', firstName: 'Amina', lastName: 'Diallo', jobTitle: 'Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', hireDate: '2025-05-27',
    phone: '(214) 555-0155', rates: [{ from: '2025-05-27', cents: 14_00 }],
    weeklyHours: 22, withholdingRate: 0.03,
    lastReviewOn: '2026-06-01', nextReviewOn: '2026-12-01',
  },
  {
    employeeNumber: 'EO-1007', firstName: 'Chukwuemeka', lastName: 'Eze', preferredName: 'Emeka',
    jobTitle: 'Operations Assistant', department: 'OPS', employmentType: 'PART_TIME', payType: 'HOURLY',
    hireDate: '2025-05-12', phone: '(214) 555-0156', rates: [{ from: '2025-05-12', cents: 16_00 }],
    weeklyHours: 24, withholdingRate: 0.03,
    lastReviewOn: '2026-06-05', nextReviewOn: '2026-12-05',
  },
  {
    employeeNumber: 'EO-1008', firstName: 'Zawadi', lastName: 'Mwangi', jobTitle: 'Weekend Barista',
    department: 'BAR', employmentType: 'PART_TIME', payType: 'HOURLY', hireDate: '2025-09-06',
    phone: '(214) 555-0157', rates: [{ from: '2025-09-06', cents: 13_50 }],
    weeklyHours: 14, withholdingRate: 0.02,
    nextReviewOn: '2026-09-06',
  },
];

export function rateOn(emp: EmployeeSeed, day: IsoDay): number {
  let rate = emp.rates[0]!.cents;
  for (const r of emp.rates) if (r.from <= day) rate = r.cents;
  return rate;
}

export const currentRate = (emp: EmployeeSeed): number => emp.rates[emp.rates.length - 1]!.cents;

export function employeeEmail(emp: EmployeeSeed): string {
  const last = emp.lastName.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
  return `${emp.firstName.toLowerCase()}.${last}@emberandoak.example`;
}
