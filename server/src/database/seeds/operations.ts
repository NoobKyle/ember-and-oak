import type { ComplianceCategory, FilingRule, InspectionResult, MaintenanceCostMethod, MaintenanceStatus, MaintenanceType, PeriodStatus, TaskPriority, WarrantyClaimStatus } from '@ember/shared';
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
  type: MaintenanceType;
  /** Employee number of whoever reported it. */
  requestedBy?: string;
  reportedOn?: IsoDay;
  resolution?: string;
  costMethod?: MaintenanceCostMethod;
  inspectionResult?: InspectionResult;
  claimStatus?: WarrantyClaimStatus;
  claimRef?: string;
  recoveredCents?: number;
  /** Employee number of the in-house technician. */
  assignedTo?: string;
  statusNote?: string;
  /** Manager who confirmed the fix (CLOSED). */
  closedBy?: string;
}

/** Costs on completed tasks match the corresponding vendor bills in the ledger. */
export const maintenanceSeeds: MaintenanceSeed[] = [
  // Completed history (costs match the service provider's bills in the ledger)
  { type: 'REPAIR', title: 'Grinder burr set replacement', asset: 'EQ-003', vendor: 'espressoService', priority: 'MEDIUM', status: 'CLOSED', closedBy: 'EO-1001',
    dueDate: '2025-10-21', reportedOn: '2025-10-17', requestedBy: 'EO-1002', completedOn: '2025-10-21', costCents: 265_00, costMethod: 'VENDOR_BILL',
    resolution: 'Burrs replaced and grinder recalibrated.' },
  { type: 'REPAIR', title: 'Emergency repair: boiler element and pump', asset: 'EQ-001', vendor: 'espressoService', priority: 'HIGH', status: 'CLOSED', closedBy: 'EO-1001',
    dueDate: '2026-01-13', reportedOn: '2026-01-13', requestedBy: 'EO-1003', completedOn: '2026-01-13', costCents: 2_840_00, costMethod: 'VENDOR_BILL',
    description: 'Machine down during morning rush; backup 1-group used for the day.',
    resolution: 'Heating element and pump replaced same day. Out of warranty on labor; scale build-up noted.' },
  { type: 'WARRANTY_CLAIM', title: 'Reach-in refrigerator evaporator fan motor', asset: 'RF-001', priority: 'HIGH', status: 'CLOSED', closedBy: 'EO-1001',
    dueDate: '2026-07-09', reportedOn: '2026-07-06', requestedBy: 'EO-1003', completedOn: '2026-07-09', costCents: 0, costMethod: 'WARRANTY',
    claimStatus: 'APPROVED', claimRef: 'PL-WC-260706-118', recoveredCents: 412_00,
    description: 'Fan noisy and box temperature drifting to 40°F.', resolution: 'Manufacturer warranty covered the part and labor ($412 value).' },
  { type: 'REPAIR', title: 'Ice machine compressor replacement', asset: 'RF-005', vendor: 'espressoService', priority: 'HIGH', status: 'CLOSED', closedBy: 'EO-1001',
    dueDate: '2026-08-11', reportedOn: '2026-08-10', requestedBy: 'EO-1002', completedOn: '2026-08-12', costCents: 1_385_00, costMethod: 'VENDOR_BILL',
    resolution: 'Compressor replaced (out of warranty since June).' },
  { type: 'PREVENTIVE', title: 'Quarterly preventive maintenance – espresso & grinders', asset: 'EQ-001', vendor: 'espressoService', priority: 'MEDIUM',
    status: 'CLOSED', closedBy: 'EO-1001', dueDate: '2026-09-02', completedOn: '2026-09-02', costCents: 385_00, recurrence: 'QUARTERLY', costMethod: 'VENDOR_BILL',
    resolution: 'Gaskets, screens and grinder calibration done.' },
  { type: 'PREVENTIVE', title: 'Dishwasher deliming and rinse-arm cleaning', asset: 'DW-001', priority: 'LOW', status: 'RESOLVED', assignedTo: 'EO-1007',
    dueDate: '2026-11-03', completedOn: '2026-11-03', recurrence: 'MONTHLY', costMethod: 'NONE', resolution: 'Done in-house by the closing crew.' },
  { type: 'INSPECTION', title: 'Hood and walk-through fire extinguisher inspection', priority: 'MEDIUM', status: 'CLOSED', closedBy: 'EO-1001',
    dueDate: '2026-06-15', completedOn: '2026-06-12', recurrence: 'ANNUAL', costMethod: 'NONE', inspectionResult: 'PASS',
    resolution: 'All extinguishers tagged; hood suppression system passed.' },
  // Open / upcoming as of AS_OF
  { type: 'PREVENTIVE', title: 'Replace water filtration cartridges', asset: 'EQ-009', priority: 'HIGH', status: 'ASSIGNED', assignedTo: 'EO-1007',
    dueDate: '2026-11-15', recurrence: 'SEMIANNUAL',
    description: 'Six-month cartridge change is overdue; scale build-up risks another boiler failure.' },
  { type: 'REPAIR', title: 'Replace worn door gasket on bar refrigerator', asset: 'RF-003', priority: 'HIGH', status: 'WAITING_PARTS', assignedTo: 'EO-1007',
    dueDate: '2026-11-10', reportedOn: '2026-11-06', requestedBy: 'EO-1003',
    statusNote: 'Gasket #G-2271 back-ordered at Lone Star Restaurant Supply; ETA Dec 2. Dairy moved to RF-001 meanwhile.',
    description: 'Unit running warm on afternoons; dairy held at 41°F+ during the Nov 6 temperature log.' },
  { type: 'PREVENTIVE', title: 'Descale and sanitize ice machine', asset: 'RF-005', priority: 'MEDIUM', status: 'OPEN',
    dueDate: '2026-11-30', recurrence: 'QUARTERLY' },
  { type: 'PREVENTIVE', title: 'Quarterly preventive maintenance – espresso & grinders', asset: 'EQ-001', vendor: 'espressoService', priority: 'MEDIUM',
    status: 'ASSIGNED', dueDate: '2026-12-02', recurrence: 'QUARTERLY' },
  { type: 'REQUEST', title: 'House grinder burrs worn – shots running fast', asset: 'EQ-002', vendor: 'espressoService', priority: 'MEDIUM', status: 'ASSIGNED',
    dueDate: '2026-12-04', reportedOn: '2026-11-26', requestedBy: 'EO-1003',
    description: 'Burrs are past 1,000 lb. Purchase request PR for a replacement set is awaiting review.' },
  { type: 'INSPECTION', title: 'Annual health department walk-through prep', priority: 'MEDIUM', status: 'ASSIGNED', assignedTo: 'EO-1002',
    dueDate: '2026-12-15', recurrence: 'ANNUAL' },
  { type: 'PREVENTIVE', title: 'Recalibrate batch brewer volumes', asset: 'EQ-007', priority: 'LOW', status: 'IN_PROGRESS', assignedTo: 'EO-1003', dueDate: '2026-12-10' },
  { type: 'REPAIR', title: 'Replace sun-faded patio umbrellas', asset: 'FF-002', priority: 'LOW', status: 'OPEN', dueDate: '2027-03-01' },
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
  /** Due-date rule for scheduling the next occurrence. */
  rule?: FilingRule;
  confirmationRef?: string;
  /** Employee number of whoever filed it. */
  completedBy?: string;
}

export const complianceSeeds: ComplianceSeed[] = [
  // Completed recent filings
  { title: 'Texas sales & use tax return – Oct 2026', category: 'TAX', authority: 'Texas Comptroller', rule: 'DAY_20', confirmationRef: 'TXC-2611-88412', completedBy: 'EO-1001', recurrence: 'MONTHLY',
    dueDate: '2026-11-20', completedOn: '2026-11-20' },
  { title: 'Federal tax deposit (Form 941) – Oct 2026', category: 'TAX', authority: 'IRS (EFTPS)', rule: 'DAY_15', confirmationRef: 'EFTPS 27026311', completedBy: 'EO-1001', recurrence: 'MONTHLY',
    dueDate: '2026-11-16', completedOn: '2026-11-16' },
  { title: 'Form 941 – Q3 2026', category: 'TAX', authority: 'IRS', rule: 'QUARTER_END_PLUS_1', confirmationRef: 'IRS e-file 941-Q3-5502', completedBy: 'EO-1001', recurrence: 'QUARTERLY',
    dueDate: '2026-11-02', completedOn: '2026-10-29' },
  { title: 'TWC employer quarterly report – Q3 2026', category: 'LABOR', authority: 'Texas Workforce Commission', rule: 'QUARTER_END_PLUS_1', confirmationRef: 'TWC-Q3-118204', completedBy: 'EO-1001', recurrence: 'QUARTERLY',
    dueDate: '2026-11-02', completedOn: '2026-10-30' },
  { title: 'Texas franchise tax no-tax-due report – 2026', category: 'TAX', authority: 'Texas Comptroller', rule: 'ANNUAL_FIXED', confirmationRef: 'WebFile 05-11-26-0093', completedBy: 'EO-1001', recurrence: 'ANNUAL',
    dueDate: '2026-05-15', completedOn: '2026-05-11' },
  { title: 'Food establishment permit renewal – 2026', category: 'PERMIT', authority: 'City of Dallas', recurrence: 'ANNUAL',
    dueDate: '2026-05-31', completedOn: '2026-05-28', document: 'Food Establishment Permit 2026–27' },
  // Upcoming
  { title: 'Federal tax deposit (Form 941) – Nov 2026', category: 'TAX', authority: 'IRS (EFTPS)', rule: 'DAY_15', recurrence: 'MONTHLY',
    dueDate: '2026-12-15' },
  { title: 'Texas sales & use tax return – Nov 2026', category: 'TAX', authority: 'Texas Comptroller', rule: 'DAY_20', recurrence: 'MONTHLY',
    dueDate: '2026-12-21', description: 'Dec 20 falls on a Sunday; due next business day. Includes catering invoices.' },
  { title: 'W-2 / W-3 filing and employee copies', category: 'LABOR', authority: 'SSA / IRS', recurrence: 'ANNUAL', dueDate: '2027-02-01' },
  { title: 'Form 1099-NEC for contractors', category: 'TAX', authority: 'IRS', recurrence: 'ANNUAL', dueDate: '2027-02-01',
    description: 'Oak Lawn Build Co. was paid in 2025; confirm whether any 2026 contractors require 1099s.' },
  { title: 'Form 941 – Q4 2026 and Form 940 (FUTA)', category: 'TAX', authority: 'IRS', recurrence: 'QUARTERLY', dueDate: '2027-02-01' },
  { title: 'TWC employer quarterly report – Q4 2026', category: 'LABOR', authority: 'Texas Workforce Commission', rule: 'QUARTER_END_PLUS_1', recurrence: 'QUARTERLY', dueDate: '2027-02-01' },
  { title: 'Food handler card – Kofi Asante (new hire)', category: 'LICENSE', authority: 'Texas DSHS-accredited course', recurrence: 'ONE_TIME',
    dueDate: '2027-02-05', description: 'Food employees must complete an accredited food handler course within 60 days of hire (start date Dec 7).' },
  { title: 'Texas franchise tax no-tax-due report – 2027', category: 'TAX', authority: 'Texas Comptroller', rule: 'ANNUAL_FIXED', recurrence: 'ANNUAL', dueDate: '2027-05-17' },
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
