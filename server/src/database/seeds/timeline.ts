import type { CompanyEventType, DocumentCategory, NotificationType } from '@ember/shared';
import { assetSeeds } from './assets';
import { EMERGENCY_OWNER_CONTRIBUTION, INITIAL_OWNER_CONTRIBUTION_CENTS } from './constants';
import type { IsoDay } from './dates';
import { loanSeeds } from './simulate/loans';

export interface EventSeed {
  date: IsoDay;
  type: CompanyEventType;
  title: string;
  description: string;
  amountCents?: number;
  entity?: { type: 'Vendor' | 'Employee' | 'Asset' | 'Loan'; key: string };
}

const sba = loanSeeds.find((l) => l.key === 'sba')!;
const equipment = loanSeeds.find((l) => l.key === 'equipment')!;
const buildout = assetSeeds.find((a) => a.assetTag === 'LH-001')!.costCents;
const cashEquipment = assetSeeds
  .filter((a) => !a.financedBy && a.category !== 'LEASEHOLD_IMPROVEMENT')
  .reduce((s, a) => s + a.costCents, 0);

/** Company history. Amounts reference the same constants the ledger uses. */
export const eventSeeds: EventSeed[] = [
  { date: '2024-10-14', type: 'MILESTONE', title: 'Business concept and plan',
    description: 'Tendai Moyo, a former specialty-coffee roastery manager, completes a business plan for a neighborhood cafe in Bishop Arts after scouting three sites.' },
  { date: '2025-01-06', type: 'FINANCIAL', title: 'Startup investment committed', amountCents: INITIAL_OWNER_CONTRIBUTION_CENTS,
    description: 'Owner commits personal savings as initial equity; funds deposited once the business account opens.' },
  { date: '2025-01-14', type: 'MILESTONE', title: 'LLC formed',
    description: 'Certificate of Formation for Ember & Oak Coffee Co., LLC filed with the Texas Secretary of State. Single-member, member-managed.' },
  { date: '2025-01-21', type: 'MILESTONE', title: 'EIN issued',
    description: 'IRS assigns the federal Employer Identification Number; business checking opened at Frontier Community Bank.' },
  { date: '2025-01-22', type: 'FINANCIAL', title: 'Owner capital deposited', amountCents: INITIAL_OWNER_CONTRIBUTION_CENTS,
    description: 'Initial capital contribution deposited to the operating account.' },
  { date: '2025-02-03', type: 'MILESTONE', title: 'Commercial lease signed', amountCents: 8_500_00, entity: { type: 'Vendor', key: 'landlord' },
    description: '10-year NNN lease for 1,500 sq ft at 418 W Davis St, Suite 100. Base rent $4,250/mo with 3 months abated for buildout, 3% annual escalation. $8,500 security deposit.' },
  { date: '2025-03-10', type: 'FINANCIAL', title: 'SBA 7(a) loan funded', amountCents: sba.principalCents, entity: { type: 'Loan', key: 'sba' },
    description: `${sba.lender}: $${(sba.principalCents / 100).toLocaleString()} at ${(sba.rateBps / 100).toFixed(2)}% over ${sba.termMonths / 12} years for buildout and working capital.` },
  { date: '2025-03-17', type: 'OPERATIONS', title: 'Renovation begins', amountCents: buildout, entity: { type: 'Vendor', key: 'contractor' },
    description: 'Oak Lawn Build Co. starts the interior finish-out: bar millwork, plumbing and electrical for the espresso bar, flooring, ADA restroom.' },
  { date: '2025-04-21', type: 'HR', title: 'First hire: Assistant Manager', entity: { type: 'Employee', key: 'EO-1002' },
    description: 'Wanjiru Kamau joins to lead hiring, training and vendor setup.' },
  { date: '2025-05-02', type: 'FINANCIAL', title: 'Espresso package financed', amountCents: equipment.principalCents, entity: { type: 'Loan', key: 'equipment' },
    description: `${equipment.lender} finances the 3-group espresso machine and two grinders over ${equipment.termMonths} months.` },
  { date: '2025-05-16', type: 'OPERATIONS', title: 'Equipment purchased and installed', amountCents: cashEquipment,
    description: 'Refrigeration, dishwasher, brewers, furniture, POS, and security systems purchased; most from Lone Star Restaurant Supply.' },
  { date: '2025-05-12', type: 'VENDOR', title: 'Vendor onboarding complete',
    description: 'Accounts opened with Trinity River Roasters, Lone Star Dairy Co-op, Oak Cliff Bakehouse, GreenCup Packaging, Bluebonnet Beverage Supply and Sparkline Janitorial.' },
  { date: '2025-05-19', type: 'HR', title: 'Opening team hired and training begins',
    description: 'Shift supervisor, three baristas and an operations assistant complete two weeks of bar training and menu development.' },
  { date: '2025-05-30', type: 'MILESTONE', title: 'Certificate of occupancy and food permit',
    description: 'Passes final building and health inspections; City of Dallas food establishment permit issued.' },
  { date: '2025-06-05', type: 'MILESTONE', title: 'Soft opening',
    description: 'Two-day friends-and-neighbors soft open with a limited menu.' },
  { date: '2025-06-07', type: 'MILESTONE', title: 'Grand opening',
    description: 'Opening day with live music on the patio; the busiest day of the first quarter.' },
  { date: '2025-08-18', type: 'OPERATIONS', title: 'Summer slowdown',
    description: 'Triple-digit heat cuts patio traffic; iced drinks and cold brew carry sales. Payroll runs above 39% of revenue.' },
  { date: '2025-09-06', type: 'HR', title: 'Weekend barista hired', entity: { type: 'Employee', key: 'EO-1008' },
    description: 'Zawadi Mwangi added for Saturday/Sunday coverage as weekend volume grows.' },
  { date: '2025-09-30', type: 'FINANCIAL', title: 'First full quarter closed',
    description: 'Q3 2025 closes at a small loss while revenue grows each month; cash hovers near $12,000.' },
  { date: '2025-10-05', type: 'FINANCIAL', title: 'Owner distributions begin', amountCents: 3_000_00,
    description: 'Monthly owner distributions start as operations approach break-even.' },
  { date: '2025-12-20', type: 'OPERATIONS', title: 'Record holiday month',
    description: 'Holiday gift bags of whole-bean coffee and catering for neighborhood offices drive the strongest month to date.' },
  { date: '2026-01-13', type: 'ISSUE', title: 'Espresso machine failure', amountCents: 2_840_00, entity: { type: 'Asset', key: 'EQ-001' },
    description: 'Boiler heating element and pump fail during the morning rush; bar runs on the backup 1-group machine for a day. Emergency repair by Metroplex Espresso Service.' },
  { date: '2026-01-15', type: 'FINANCIAL', title: 'Distributions paused, marketing cut',
    description: 'With January sales down 29% from December, the owner pauses distributions and the marketing retainer, and stretches non-critical vendor payments.' },
  { date: '2026-01-26', type: 'ISSUE', title: 'Ice storm closes cafe for two days',
    description: 'Freezing rain closes the cafe Jan 26–27; reduced hours on Jan 28.' },
  { date: '2026-02-10', type: 'ISSUE', title: 'SBA payment late', entity: { type: 'Loan', key: 'sba' },
    description: 'February SBA payment goes out three days late with an $80 late fee during the cash squeeze.' },
  { date: EMERGENCY_OWNER_CONTRIBUTION.date, type: 'FINANCIAL', title: 'Owner cash injection', amountCents: EMERGENCY_OWNER_CONTRIBUTION.cents,
    description: 'Owner contributes additional capital to cover the winter shortfall and catch up on overdue bills.' },
  { date: '2026-03-01', type: 'VENDOR', title: 'Dairy price increase', entity: { type: 'Vendor', key: 'dairy' },
    description: 'Lone Star Dairy Co-op raises prices 8% across the board, citing feed and fuel costs. Dairy cost rises from 6.2% to 6.7% of sales.' },
  { date: '2026-03-02', type: 'HR', title: 'First annual raises',
    description: 'Shift supervisor to $18.00/hr and senior barista to $14.50/hr after one-year reviews.' },
  { date: '2026-03-16', type: 'ISSUE', title: 'Unexpected CAM reconciliation', amountCents: 1_340_00, entity: { type: 'Vendor', key: 'landlord' },
    description: 'Landlord bills a 2025 NNN true-up after a property tax reassessment.' },
  { date: '2026-04-01', type: 'OPERATIONS', title: 'Menu price increase',
    description: 'Drink prices rise about $0.25 to offset dairy and wage increases; average ticket goes from about $8.35 to $8.60.' },
  { date: '2026-05-05', type: 'FINANCIAL', title: 'Distributions resume', amountCents: 3_000_00,
    description: 'Owner distributions resume after the first clearly profitable month since December, helped by the April menu price increase.' },
  { date: '2026-06-01', type: 'HR', title: 'Assistant manager raise', entity: { type: 'Employee', key: 'EO-1002' },
    description: 'Salary increased from $44,000 to $46,000.' },
  { date: '2026-08-11', type: 'ISSUE', title: 'Ice machine compressor failure', amountCents: 1_385_00, entity: { type: 'Asset', key: 'RF-005' },
    description: 'Compressor fails in August heat, out of warranty; ice purchased retail for two days until the repair.' },
  { date: '2026-09-08', type: 'OPERATIONS', title: 'Office catering partnership',
    description: 'Weekly coffee and pastry catering for two Oak Cliff offices begins, lifting September and October sales.' },
  { date: '2026-10-20', type: 'ISSUE', title: 'October bills set aside',
    description: 'Three October vendor invoices were held for review during a busy month and missed their due dates.' },
  { date: '2026-11-12', type: 'VENDOR', title: 'Insurance renewal quote received', amountCents: 5_310_00, entity: { type: 'Vendor', key: 'insurance' },
    description: "Redbud Mutual quotes the 2027 business owner's policy at $5,310 (+12%). The current policy expires Dec 31, 2026." },
];

export interface DocumentSeed {
  title: string;
  category: DocumentCategory;
  description: string;
  fileName: string;
  issuedAt: IsoDay;
  expiresAt?: IsoDay;
  vendor?: string;
  employee?: string;
}

export const documentSeeds: DocumentSeed[] = [
  { title: 'Certificate of Formation – LLC', category: 'FORMATION', fileName: 'certificate-of-formation.pdf', issuedAt: '2025-01-14',
    description: 'Texas Secretary of State filing for Ember & Oak Coffee Co., LLC.' },
  { title: 'IRS EIN Assignment Letter', category: 'TAX', fileName: 'ein-assignment-letter.pdf', issuedAt: '2025-01-21',
    description: 'Federal Employer Identification Number confirmation.' },
  { title: 'Texas Sales and Use Tax Permit', category: 'TAX', fileName: 'tx-sales-tax-permit.pdf', issuedAt: '2025-04-08',
    description: 'Texas Comptroller sales tax permit; monthly filer.' },
  { title: 'Commercial Lease – 418 W Davis St, Suite 100', category: 'CONTRACT', fileName: 'lease-418-w-davis.pdf',
    issuedAt: '2025-02-03', expiresAt: '2035-02-28', vendor: 'landlord',
    description: '10-year NNN lease with two 5-year renewal options.' },
  { title: 'SBA 7(a) Loan Agreement', category: 'CONTRACT', fileName: 'sba-loan-agreement.pdf', issuedAt: '2025-03-10', expiresAt: '2035-03-10',
    description: 'Frontier Community Bank note, security agreement and personal guarantee.' },
  { title: 'Equipment Finance Agreement', category: 'CONTRACT', fileName: 'equipment-finance-agreement.pdf', issuedAt: '2025-05-02', expiresAt: '2029-05-02',
    description: 'Summit Equipment Finance agreement covering EQ-001, EQ-002 and EQ-003.' },
  { title: 'Certificate of Occupancy', category: 'LICENSE', fileName: 'certificate-of-occupancy.pdf', issuedAt: '2025-05-30',
    description: 'City of Dallas certificate of occupancy for restaurant use.' },
  { title: 'Food Establishment Permit 2026–27', category: 'PERMIT', fileName: 'food-establishment-permit-2026.pdf',
    issuedAt: '2026-05-28', expiresAt: '2027-05-31', description: 'City of Dallas retail food establishment permit (renewed).' },
  { title: "Business Owner's Policy 2026", category: 'INSURANCE', fileName: 'bop-policy-2026.pdf', issuedAt: '2026-01-01',
    expiresAt: '2026-12-31', vendor: 'insurance', description: 'General liability and property coverage. Expires Dec 31, 2026.' },
  { title: "BOP Renewal Quote 2027", category: 'INSURANCE', fileName: 'bop-renewal-quote-2027.pdf', issuedAt: '2026-11-12',
    expiresAt: '2026-12-15', vendor: 'insurance', description: 'Renewal quote at $5,310 annual premium (+12%). Quote valid until Dec 15.' },
  { title: 'Wholesale Coffee Supply Agreement', category: 'CONTRACT', fileName: 'trinity-river-supply-agreement.pdf',
    issuedAt: '2025-05-01', expiresAt: '2027-04-30', vendor: 'roaster', description: 'Two-year pricing and delivery terms.' },
  { title: 'Dairy Price Change Notice', category: 'OTHER', fileName: 'lone-star-dairy-price-notice.pdf', issuedAt: '2026-02-02',
    vendor: 'dairy', description: '8% price increase effective March 1, 2026.' },
  { title: 'Espresso Machine Repair Invoice', category: 'INVOICE', fileName: 'mes-emergency-repair-2026-01.pdf',
    issuedAt: '2026-01-13', vendor: 'espressoService', description: 'Boiler element and pump replacement on EQ-001.' },
  { title: 'Employee Handbook', category: 'POLICY', fileName: 'employee-handbook-v2.pdf', issuedAt: '2026-01-05',
    description: 'Staff policies, scheduling, tip pooling and food safety.' },
  { title: 'Food Handler Certificate – Kwame Mensah', category: 'HR', fileName: 'food-handler-eo-1003.pdf',
    issuedAt: '2025-05-08', expiresAt: '2027-05-08', employee: 'EO-1003', description: 'Texas-accredited food handler certificate.' },
  { title: 'Certified Food Manager – Wanjiru Kamau', category: 'HR', fileName: 'cfm-eo-1002.pdf',
    issuedAt: '2025-04-28', expiresAt: '2030-04-28', employee: 'EO-1002', description: 'Certified food protection manager.' },
];

export interface NotificationSeed {
  user: 'owner' | 'asstManager' | 'bookkeeper';
  type: NotificationType;
  title: string;
  message: string;
  /** A route, or "vendor:<key>" / "loan:<key>" resolved to that record at seed time. */
  link?: string;
  createdAt: IsoDay;
  read?: boolean;
}

export const notificationSeeds: NotificationSeed[] = [
  { user: 'owner', type: 'WARNING', createdAt: '2026-11-12', title: 'Insurance policy expires Dec 31',
    message: "Redbud Mutual's 2027 renewal quote is $5,310 (+12%) and is valid until Dec 15. Review coverage or shop alternatives.", link: 'vendor:insurance' },
  { user: 'owner', type: 'ALERT', createdAt: '2026-11-19', title: '3 vendor bills overdue',
    message: 'GreenCup Packaging, Okafor & Lane CPAs and Sparkline Janitorial have unpaid October invoices past their due dates.', link: '/finance' },
  { user: 'bookkeeper', type: 'TASK', createdAt: '2026-11-20', title: 'November close checklist',
    message: 'Reconcile checking, count inventory and record November depreciation after month-end.' },
  { user: 'owner', type: 'TASK', createdAt: '2026-11-25', title: 'SBA payment due Dec 10',
    message: 'Frontier Community Bank SBA 7(a) monthly payment is scheduled for Dec 10.', link: 'loan:sba' },
  { user: 'asstManager', type: 'INFO', createdAt: '2026-11-24', title: 'Payroll approved',
    message: 'Payroll for the period ending Nov 22 is approved for direct deposit on Nov 27.', read: true },
  { user: 'owner', type: 'INFO', createdAt: '2026-11-03', title: 'October sales up 6% over September',
    message: 'POS sales up 4% and catering invoices added $3,982 in October.', read: true },
];
