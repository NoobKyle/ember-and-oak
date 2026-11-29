import type { ComplianceCategory, MaintenanceStatus, PeriodStatus, TaskPriority } from '@ember/shared';
import { AS_OF } from './constants';
import { addDays, monthKey, monthsBetween, type IsoDay } from './dates';

// ── Maintenance ─────────────────────────────────────────────────────────

export interface MaintenanceSeed {
  title: string;
  description?: string;
  asset?: string; // asset tag
  vendor?: string; // vendor key
  priority: TaskPriority;
  status: MaintenanceStatus;
  dueDate: IsoDay;
  completedOn?: IsoDay;
  costCents?: number;
  recurrence?: string;
}

/** Costs on completed tasks match the corresponding vendor bills in the ledger. */
export const maintenanceSeeds: MaintenanceSeed[] = [
  // Completed history
  { title: 'Grinder burr set replacement', asset: 'EQ-003', vendor: 'espressoService', priority: 'MEDIUM', status: 'COMPLETED',
    dueDate: '2025-10-21', completedOn: '2025-10-21', costCents: 265_00 },
  { title: 'Emergency repair: boiler element and pump', asset: 'EQ-001', vendor: 'espressoService', priority: 'HIGH', status: 'COMPLETED',
    dueDate: '2026-01-13', completedOn: '2026-01-13', costCents: 2_840_00,
    description: 'Machine down during morning rush; backup 1-group used for the day.' },
  { title: 'Ice machine compressor replacement', asset: 'RF-005', vendor: 'espressoService', priority: 'HIGH', status: 'COMPLETED',
    dueDate: '2026-08-11', completedOn: '2026-08-12', costCents: 1_385_00 },
  { title: 'Quarterly preventive maintenance – espresso & grinders', asset: 'EQ-001', vendor: 'espressoService', priority: 'MEDIUM',
    status: 'COMPLETED', dueDate: '2026-09-02', completedOn: '2026-09-02', costCents: 385_00, recurrence: 'QUARTERLY' },
  { title: 'Dishwasher deliming and rinse-arm cleaning', asset: 'DW-001', priority: 'LOW', status: 'COMPLETED',
    dueDate: '2026-11-03', completedOn: '2026-11-03', recurrence: 'MONTHLY' },
  { title: 'Hood and walk-through fire extinguisher inspection', priority: 'MEDIUM', status: 'COMPLETED',
    dueDate: '2026-06-15', completedOn: '2026-06-12', recurrence: 'ANNUAL' },
  // Open / upcoming as of AS_OF
  { title: 'Replace water filtration cartridges', asset: 'EQ-009', priority: 'HIGH', status: 'OPEN',
    dueDate: '2026-11-15', recurrence: 'SEMIANNUAL',
    description: 'Six-month cartridge change is overdue; scale build-up risks another boiler failure.' },
  { title: 'Replace worn door gasket on bar refrigerator', asset: 'RF-003', priority: 'HIGH', status: 'OPEN',
    dueDate: '2026-11-10', description: 'Unit running warm on afternoons; dairy held at 41°F+ during the Nov 6 temperature log.' },
  { title: 'Descale and sanitize ice machine', asset: 'RF-005', priority: 'MEDIUM', status: 'OPEN',
    dueDate: '2026-11-30', recurrence: 'QUARTERLY' },
  { title: 'Quarterly preventive maintenance – espresso & grinders', asset: 'EQ-001', vendor: 'espressoService', priority: 'MEDIUM',
    status: 'SCHEDULED', dueDate: '2026-12-02', recurrence: 'QUARTERLY' },
  { title: 'Recalibrate batch brewer volumes', asset: 'EQ-007', priority: 'LOW', status: 'OPEN', dueDate: '2026-12-10' },
  { title: 'Replace sun-faded patio umbrellas', asset: 'FF-002', priority: 'LOW', status: 'OPEN', dueDate: '2027-03-01' },
];

// ── Compliance ──────────────────────────────────────────────────────────

export interface ComplianceSeed {
  title: string;
  category: ComplianceCategory;
  authority: string;
  description?: string;
  dueDate: IsoDay;
  completedOn?: IsoDay;
  recurrence: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'ONE_TIME';
  /** Document title to link. */
  document?: string;
}

export const complianceSeeds: ComplianceSeed[] = [
  // Completed recent filings
  { title: 'Texas sales & use tax return – Oct 2026', category: 'TAX', authority: 'Texas Comptroller', recurrence: 'MONTHLY',
    dueDate: '2026-11-20', completedOn: '2026-11-20' },
  { title: 'Federal tax deposit (Form 941) – Oct 2026', category: 'TAX', authority: 'IRS (EFTPS)', recurrence: 'MONTHLY',
    dueDate: '2026-11-16', completedOn: '2026-11-16' },
  { title: 'Form 941 – Q3 2026', category: 'TAX', authority: 'IRS', recurrence: 'QUARTERLY',
    dueDate: '2026-11-02', completedOn: '2026-10-29' },
  { title: 'TWC employer quarterly report – Q3 2026', category: 'LABOR', authority: 'Texas Workforce Commission', recurrence: 'QUARTERLY',
    dueDate: '2026-11-02', completedOn: '2026-10-30' },
  { title: 'Texas franchise tax no-tax-due report – 2026', category: 'TAX', authority: 'Texas Comptroller', recurrence: 'ANNUAL',
    dueDate: '2026-05-15', completedOn: '2026-05-11' },
  { title: 'Food establishment permit renewal – 2026', category: 'PERMIT', authority: 'City of Dallas', recurrence: 'ANNUAL',
    dueDate: '2026-05-31', completedOn: '2026-05-28', document: 'Food Establishment Permit 2026–27' },
  // Upcoming
  { title: 'Federal tax deposit (Form 941) – Nov 2026', category: 'TAX', authority: 'IRS (EFTPS)', recurrence: 'MONTHLY',
    dueDate: '2026-12-15' },
  { title: 'Texas sales & use tax return – Nov 2026', category: 'TAX', authority: 'Texas Comptroller', recurrence: 'MONTHLY',
    dueDate: '2026-12-21', description: 'Dec 20 falls on a Sunday; due next business day. Includes catering invoices.' },
  { title: "Business owner's policy renewal", category: 'INSURANCE', authority: 'Redbud Mutual Insurance', recurrence: 'ANNUAL',
    dueDate: '2026-12-31', description: 'Bind 2027 coverage before expiry. Quote $5,310 (+12%) valid until Dec 15.',
    document: 'BOP Renewal Quote 2027' },
  { title: 'W-2 / W-3 filing and employee copies', category: 'LABOR', authority: 'SSA / IRS', recurrence: 'ANNUAL', dueDate: '2027-02-01' },
  { title: 'Form 1099-NEC for contractors', category: 'TAX', authority: 'IRS', recurrence: 'ANNUAL', dueDate: '2027-02-01',
    description: 'Oak Lawn Build Co. was paid in 2025; confirm whether any 2026 contractors require 1099s.' },
  { title: 'Form 941 – Q4 2026 and Form 940 (FUTA)', category: 'TAX', authority: 'IRS', recurrence: 'QUARTERLY', dueDate: '2027-02-01' },
  { title: 'TWC employer quarterly report – Q4 2026', category: 'LABOR', authority: 'Texas Workforce Commission', recurrence: 'QUARTERLY', dueDate: '2027-02-01' },
  { title: 'Texas franchise tax no-tax-due report – 2027', category: 'TAX', authority: 'Texas Comptroller', recurrence: 'ANNUAL', dueDate: '2027-05-17' },
  { title: 'Food handler certificate renewal – Kwame Mensah', category: 'LICENSE', authority: 'Texas DSHS-accredited provider',
    recurrence: 'ONE_TIME', dueDate: '2027-05-08', document: 'Food Handler Certificate – Kwame Mensah' },
  { title: 'Food establishment permit renewal – 2027', category: 'PERMIT', authority: 'City of Dallas', recurrence: 'ANNUAL', dueDate: '2027-05-31' },
];

// ── Accounting periods ──────────────────────────────────────────────────

export interface PeriodSeed {
  month: string;
  status: PeriodStatus;
  closedOn?: IsoDay;
  reviewedOn?: IsoDay;
  notes?: string;
}

/** Bookkeeper closes ~10 days after month end; owner reviews a few days later. Oct 2026 awaits review. */
export function periodSeeds(): PeriodSeed[] {
  return monthsBetween('2025-01', monthKey(AS_OF)).map((month) => {
    const next = monthKey(addDays(`${month}-28`, 7));
    if (month === monthKey(AS_OF)) return { month, status: 'OPEN' };
    if (month === '2026-10') {
      return { month, status: 'CLOSED', closedOn: `${next}-12`, notes: 'Closed by Okafor & Lane CPAs. Awaiting owner review.' };
    }
    return { month, status: 'REVIEWED', closedOn: `${next}-10`, reviewedOn: `${next}-14` };
  });
}
