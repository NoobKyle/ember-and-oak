/**
 * Fictional legal, regulatory, insurance and contract records for Ember & Oak.
 * Reference numbers are made up. Real requirements must be verified with each authority.
 */
import type { InsurancePolicyType, LegalRecordKind, RegInspectionResult, RegInspectionType } from '@ember/shared';
import type { IsoDay } from './dates';

export interface LegalRecordSeed {
  kind: LegalRecordKind;
  type: string;
  title: string;
  issuer: string;
  referenceNumber?: string;
  holder?: string;
  employee?: string;
  issuedOn?: IsoDay;
  effectiveOn?: IsoDay;
  expiresOn?: IsoDay;
  renewalCadence?: 'ANNUAL' | 'BIENNIAL' | 'FIVE_YEARS' | 'NONE';
  renewalLeadDays?: number;
  status?: 'ACTIVE' | 'PENDING' | 'SUPERSEDED';
  details?: Array<[string, string]>;
  summary?: string;
  /** Document title to link (existing or in NEW_DOCUMENTS). */
  document?: string;
  /** Title of an earlier term this record renewed. */
  renewedFrom?: string;
}

const LLC = 'Ember & Oak Coffee Co., LLC';

export const LEGAL_RECORD_SEEDS: LegalRecordSeed[] = [
  // ── Corporate records ──
  {
    kind: 'CORPORATE', type: 'LLC_FORMATION', title: 'Certificate of Formation (Texas LLC)', issuer: 'Texas Secretary of State', referenceNumber: '0805112447',
    holder: LLC, issuedOn: '2025-01-14', effectiveOn: '2025-01-14', renewalCadence: 'NONE', document: 'Certificate of Formation – LLC',
    details: [['Entity type', 'Domestic limited liability company'], ['Management', 'Member-managed'], ['Registered agent', 'Tendai Moyo, 418 W Davis St, Suite 100, Dallas TX 75208'], ['Organizer', 'Tendai Moyo'], ['Filing fee', '$300']],
    summary: 'Creates the LLC as a legal entity separate from its owner. Texas LLCs do not renew the certificate, but must keep the registered agent current and file franchise tax reports each year.',
  },
  {
    kind: 'CORPORATE', type: 'OPERATING_AGREEMENT', title: 'Company Agreement (single-member operating agreement)', issuer: 'Internal (signed by the member)', holder: LLC,
    issuedOn: '2025-01-14', effectiveOn: '2025-01-14', renewalCadence: 'NONE', document: 'Company Agreement – Ember & Oak Coffee Co., LLC',
    details: [['Member', 'Tendai Moyo (100%)'], ['Management', 'Member-managed'], ['Fiscal year', 'Calendar year'], ['Tax classification', 'Disregarded entity (Schedule C)'], ['Amendments', 'None']],
    summary: 'Sets out ownership, management, capital contributions, distributions and what happens if the member dies or sells. Even a one-owner LLC should have one: it supports the liability shield and lenders ask for it.',
  },
  {
    kind: 'CORPORATE', type: 'OWNERSHIP', title: 'Membership interest ledger', issuer: 'Internal', holder: 'Tendai Moyo', issuedOn: '2025-01-22', effectiveOn: '2025-01-14', renewalCadence: 'NONE',
    document: 'Membership Interest Ledger',
    details: [['Member', 'Tendai Moyo'], ['Ownership', '100%'], ['Contribution 2025-01-22', '$85,000.00 cash'], ['Contribution 2026-02-12', '$15,000.00 cash'], ['Total contributed', '$100,000.00 (ties to GL 3000 Owner Contributions)'], ['Transfers', 'None']],
    summary: 'Who owns the company and what they put in. Every contribution here matches an entry to 3000 Owner Contributions in the ledger.',
  },
  {
    kind: 'CORPORATE', type: 'EIN', title: 'Employer Identification Number', issuer: 'Internal Revenue Service', referenceNumber: '00-1847392', holder: LLC,
    issuedOn: '2025-01-21', renewalCadence: 'NONE', document: 'IRS EIN Assignment Letter',
    details: [['Form', 'CP 575 confirmation'], ['Used for', 'Payroll tax deposits, Form 941/940, W-2s, bank account, sales tax permit'], ['Responsible party', 'Tendai Moyo']],
    summary: 'The business’s federal tax ID. It never expires; update the IRS (Form 8822-B) if the responsible party or address changes.',
  },
  {
    kind: 'CORPORATE', type: 'ASSUMED_NAME', title: 'Assumed name certificate: “Ember & Oak Coffee Co.”', issuer: 'Texas Secretary of State', referenceNumber: '0805112447-AN1', holder: LLC,
    issuedOn: '2025-01-28', expiresOn: '2035-01-28', renewalCadence: 'NONE', renewalLeadDays: 120, document: 'Assumed Name Certificate',
    details: [['Assumed name', 'Ember & Oak Coffee Co.'], ['Term', '10 years'], ['County of business', 'Dallas']],
    summary: 'Lets the LLC trade under a name that differs from its legal name (without “LLC”). Texas assumed name certificates last up to 10 years.',
  },
  {
    kind: 'CORPORATE', type: 'COMMERCIAL_LEASE', title: 'Commercial lease – 418 W Davis St, Suite 100', issuer: 'Davis Street Properties LLC', referenceNumber: 'DSP-L-0417',
    holder: LLC, issuedOn: '2025-02-03', effectiveOn: '2025-03-01', expiresOn: '2035-02-28', renewalCadence: 'NONE', renewalLeadDays: 365,
    document: 'Commercial Lease – 418 W Davis St, Suite 100',
    details: [['Premises', '1,500 sq ft retail, ground floor'], ['Term', '10 years (Mar 1, 2025 – Feb 28, 2035)'], ['Type', 'Triple net (NNN): tenant pays share of taxes, insurance and maintenance'],
      ['Rent', 'Base rent plus NNN charges billed monthly; base rent rises 3% each March'], ['Renewal options', 'Two 5-year options; written notice 180 days before expiry'], ['Personal guarantee', 'Tendai Moyo, limited to 24 months’ rent']],
    summary: 'The largest fixed commitment the business has. See contract CT for payments; the renewal option notice deadline is Sep 1, 2034.',
  },
  // ── Permits & licenses ──
  {
    kind: 'PERMIT', type: 'SALES_TAX_PERMIT', title: 'Texas sales and use tax permit', issuer: 'Texas Comptroller of Public Accounts', referenceNumber: '3-20884-1157-2', holder: LLC,
    issuedOn: '2025-04-08', renewalCadence: 'NONE', document: 'Texas Sales and Use Tax Permit',
    details: [['Filing frequency', 'Monthly (due the 20th of the following month)'], ['Location', '418 W Davis St, Suite 100'], ['Combined rate', '8.25% (6.25% state + 2% local)'], ['Display', 'Posted at the front counter']],
    summary: 'Required to collect sales tax on prepared food and retail goods. Texas permits do not expire but must be kept active by filing every period, even with no sales.',
  },
  {
    kind: 'PERMIT', type: 'FOOD_ESTABLISHMENT', title: 'Food establishment permit 2025–26', issuer: 'City of Dallas, Environmental Health', referenceNumber: 'FE-25-017311', holder: LLC,
    issuedOn: '2025-05-29', effectiveOn: '2025-05-29', expiresOn: '2026-05-31', renewalCadence: 'ANNUAL', status: 'SUPERSEDED',
    details: [['Category', 'Retail food establishment – limited menu'], ['Fee', '$475']],
  },
  {
    kind: 'PERMIT', type: 'FOOD_ESTABLISHMENT', title: 'Food establishment permit 2026–27', issuer: 'City of Dallas, Environmental Health', referenceNumber: 'FE-26-018842', holder: LLC,
    issuedOn: '2026-05-28', effectiveOn: '2026-06-01', expiresOn: '2027-05-31', renewalCadence: 'ANNUAL', renewalLeadDays: 60, document: 'Food Establishment Permit 2026–27',
    renewedFrom: 'Food establishment permit 2025–26',
    details: [['Category', 'Retail food establishment – limited menu'], ['Fee', '$495'], ['Certified food manager on staff', 'Wanjiru Kamau (CFM)'], ['Display', 'Posted by the front door']],
    summary: 'The city’s permission to prepare and serve food at this address. Renewed annually; routine inspections are tied to it.',
  },
  {
    kind: 'PERMIT', type: 'CERTIFICATE_OF_OCCUPANCY', title: 'Certificate of occupancy', issuer: 'City of Dallas, Building Inspection', referenceNumber: 'CO-2505-30-1187', holder: LLC,
    issuedOn: '2025-05-30', renewalCadence: 'NONE', document: 'Certificate of Occupancy',
    details: [['Use', 'Restaurant without drive-through'], ['Occupant load', '49'], ['Re-apply when', 'Use, ownership or floor plan changes']],
    summary: 'Confirms the space meets building and fire codes for restaurant use. Needed before the food permit could be issued.',
  },
  {
    kind: 'PERMIT', type: 'SIGN_PERMIT', title: 'Sign permit – illuminated blade sign', issuer: 'City of Dallas, Building Inspection', referenceNumber: 'SGN-25-04412', holder: LLC,
    issuedOn: '2025-05-12', renewalCadence: 'NONE', details: [['Sign', 'FF-004 exterior blade sign, 24 × 36 in, LED'], ['Inspection', 'Passed 2025-05-20']],
  },
  {
    kind: 'LICENSE', type: 'FOOD_MANAGER_CERT', title: 'Certified Food Manager – Wanjiru Kamau', issuer: 'Texas DSHS-licensed program', referenceNumber: 'CFM-TX-662190', employee: 'EO-1002',
    issuedOn: '2025-04-28', expiresOn: '2030-04-28', renewalCadence: 'FIVE_YEARS', renewalLeadDays: 90, document: 'Certified Food Manager – Wanjiru Kamau',
    details: [['Requirement', 'At least one certified food manager employed by the establishment'], ['Backup', 'Tendai Moyo enrolled for Q1 2027']],
  },
  ...([
    ['EO-1003', 'Kwame Mensah', '2025-05-08', '2027-05-08'],
    ['EO-1004', 'Thandiwe Ndlovu', '2025-05-25', '2027-05-25'],
    ['EO-1005', 'Amara Okonkwo', '2025-05-25', '2027-05-25'],
    ['EO-1006', 'Amina Diallo', '2025-06-02', '2027-06-02'],
    ['EO-1007', 'Chukwuemeka Eze', '2025-05-18', '2027-05-18'],
    ['EO-1008', 'Zawadi Mwangi', '2025-09-12', '2027-09-12'],
  ] as const).map(([emp, name, issued, expires]): LegalRecordSeed => ({
    kind: 'LICENSE', type: 'FOOD_HANDLER', title: `Food handler card – ${name}`, issuer: 'Texas DSHS-accredited course', employee: emp,
    issuedOn: issued, expiresOn: expires, renewalCadence: 'BIENNIAL', renewalLeadDays: 60, document: `Food Handler Certificate – ${name}`,
    details: [['Requirement', 'Food employees complete an accredited course within 60 days of hire; valid 2 years']],
  })),
  // ── Employer records ──
  {
    kind: 'EMPLOYER', type: 'TWC_ACCOUNT', title: 'Texas Workforce Commission employer account', issuer: 'Texas Workforce Commission', referenceNumber: '99-887766-5', holder: LLC,
    issuedOn: '2025-05-20', renewalCadence: 'NONE',
    details: [['Purpose', 'State unemployment tax (SUTA) and quarterly wage reports'], ['2026 rate', '2.7% on the first $9,000 per employee'], ['Reports', 'Quarterly, due the last day of the month after the quarter']],
  },
  {
    kind: 'EMPLOYER', type: 'FEDERAL_PAYROLL', title: 'Federal payroll tax deposits (EFTPS enrollment)', issuer: 'IRS / U.S. Treasury', referenceNumber: 'EFTPS PIN on file', holder: LLC,
    issuedOn: '2025-02-04', renewalCadence: 'NONE',
    details: [['Depositor schedule', 'Monthly (deposit by the 15th of the following month)'], ['Returns', 'Form 941 quarterly; Form 940 annually'], ['Year-end', 'W-2/W-3 by Jan 31']],
  },
  {
    kind: 'EMPLOYER', type: 'NEW_HIRE_REPORTING', title: 'New hire reporting – Texas Attorney General', issuer: 'Texas Office of the Attorney General', holder: LLC, issuedOn: '2025-05-02', renewalCadence: 'NONE',
    details: [['Rule', 'Report each new or rehired employee within 20 days of hire'], ['Last report', 'Kofi Asante – due by Dec 27, 2026 (start date Dec 7)']],
  },
  {
    kind: 'EMPLOYER', type: 'I9_W4', title: 'Form I-9 and W-4 records', issuer: 'USCIS / IRS (kept on site)', holder: LLC, issuedOn: '2025-04-21', renewalCadence: 'NONE',
    details: [['On file', '9 of 9 employees (Kofi Asante section 2 due within 3 business days of start)'], ['I-9 retention', '3 years after hire or 1 year after termination, whichever is later'], ['Storage', 'Locked office cabinet, separate from personnel files']],
  },
  {
    kind: 'EMPLOYER', type: 'LABOR_POSTERS', title: 'Federal and Texas labor law posters', issuer: 'U.S. DOL / Texas Workforce Commission', holder: LLC,
    issuedOn: '2026-01-15', expiresOn: '2027-01-31', renewalCadence: 'ANNUAL', renewalLeadDays: 60,
    details: [['Posted', 'Break room'], ['Includes', 'FLSA minimum wage, OSHA, EEO, FMLA, Texas Payday Law, unemployment, workers’ comp notice'], ['Review', 'Check each January for updated versions']],
  },
  {
    kind: 'EMPLOYER', type: 'WORKERS_COMP_NOTICE', title: 'Workers’ compensation coverage notice (Notice 6)', issuer: 'Texas Department of Insurance, DWC', holder: LLC,
    issuedOn: '2026-01-01', expiresOn: '2026-12-31', renewalCadence: 'ANNUAL', renewalLeadDays: 45,
    details: [['Status', 'Subscriber: carries workers’ compensation through Redbud Mutual'], ['Posting', 'Break room, English and Spanish'], ['Update when', 'Policy renews or carrier changes']],
    summary: 'Texas employers who carry workers’ comp must post notice of coverage; update it when the policy renews on Jan 1.',
  },
  // ── Tax records ──
  {
    kind: 'TAX', type: 'FRANCHISE_TAX', title: 'Texas franchise tax account', issuer: 'Texas Comptroller of Public Accounts', referenceNumber: '3-20884-1157-2', holder: LLC,
    issuedOn: '2025-01-14', renewalCadence: 'NONE',
    details: [['Annual report due', 'May 15'], ['2026 filing', 'No-tax-due report and Public Information Report, filed May 11, 2026'], ['Threshold', 'Revenue below the no-tax-due threshold (verify the current amount)']],
  },
  {
    kind: 'TAX', type: 'SALES_TAX_FILINGS', title: 'Sales and use tax filing history', issuer: 'Texas Comptroller of Public Accounts', referenceNumber: '3-20884-1157-2', holder: LLC,
    issuedOn: '2025-06-20', renewalCadence: 'NONE',
    details: [['Frequency', 'Monthly'], ['First return', 'May 2025 (opening month)'], ['Timely-filing discount', '0.5% of tax due when filed and paid on time'], ['Records kept', 'Daily POS summaries and returns for 4 years']],
  },
  {
    kind: 'TAX', type: 'INCOME_TAX', title: 'Federal income tax (Schedule C via owner’s Form 1040)', issuer: 'Internal Revenue Service', holder: 'Tendai Moyo', issuedOn: '2026-04-15', renewalCadence: 'NONE',
    details: [['2025 return', 'Filed by Okafor & Lane CPAs on Apr 14, 2026'], ['Estimated tax', 'Owner pays quarterly estimates personally'], ['Records', 'Ledger, bank statements and receipts kept 7 years']],
  },
];

// ── Inspections ─────────────────────────────────────────────────────────────

export interface InspectionSeed {
  date: IsoDay;
  authority: string;
  type: RegInspectionType;
  inspector: string;
  score?: number;
  result: RegInspectionResult;
  violations: Array<{ code: string; description: string; severity: 'MINOR' | 'MAJOR' | 'CRITICAL'; corrected: boolean; correctedOn?: IsoDay }>;
  notes: string;
  nextExpected?: IsoDay;
  permit?: string;
  document?: string;
}

export const INSPECTION_SEEDS: InspectionSeed[] = [
  {
    date: '2025-05-27', authority: 'City of Dallas, Environmental Health', type: 'PRE_OPENING', inspector: 'Inspector R. Alvarez', result: 'PASS', violations: [],
    notes: 'Pre-opening inspection for the food establishment permit. Hand sinks, three-compartment sink, refrigeration and plan review all approved.',
    permit: 'Food establishment permit 2025–26', document: 'Health Inspection Report – Pre-opening 2025',
  },
  {
    date: '2026-03-18', authority: 'City of Dallas, Environmental Health', type: 'ROUTINE', inspector: 'Inspector M. Chen', score: 94, result: 'PASS_WITH_VIOLATIONS',
    violations: [
      { code: '5-205.11', description: 'Hand sink at the bar partly blocked by a milk crate.', severity: 'MINOR', corrected: true, correctedOn: '2026-03-18' },
      { code: '3-501.17', description: 'Cold brew batch in RF-001 missing a date label.', severity: 'MINOR', corrected: true, correctedOn: '2026-03-18' },
    ],
    notes: 'Both items corrected during the inspection. Staff knowledgeable; temperature logs complete.', nextExpected: '2026-12-01',
    permit: 'Food establishment permit 2025–26', document: 'Health Inspection Report – March 2026',
  },
  {
    date: '2026-06-12', authority: 'Dallas Fire-Rescue, Fire Prevention', type: 'FIRE', inspector: 'Fire Inspector D. Okoro', result: 'PASS', violations: [],
    notes: 'Extinguishers tagged, exits clear, hood suppression system certified, occupant load sign posted.', nextExpected: '2027-06-12',
  },
];

// ── Insurance ───────────────────────────────────────────────────────────────

export interface PolicySeed {
  policyNumber: string;
  type: InsurancePolicyType;
  title: string;
  effectiveOn: IsoDay;
  expiresOn: IsoDay;
  premiumCents: number;
  deductibleCents: number;
  coverages: Array<[string, number, string?]>;
  status: 'ACTIVE' | 'PENDING_RENEWAL' | 'RENEWED';
  notes?: string;
  document?: string;
  renewedFrom?: string;
}

export const POLICY_SEEDS: PolicySeed[] = [
  {
    policyNumber: 'RMI-BOP-2025-31187', type: 'BOP', title: 'Business owner’s policy 2025', effectiveOn: '2025-05-01', expiresOn: '2025-12-31', premiumCents: 2_430_00, deductibleCents: 1_000_00,
    coverages: [['General liability – each occurrence', 1_000_000_00], ['General liability – aggregate', 2_000_000_00], ['Business personal property', 180_000_00], ['Business income', 60_000_00, '12 months actual loss sustained']],
    status: 'RENEWED', notes: 'Short first term from opening; paid in full.',
  },
  {
    policyNumber: 'RMI-WC-2025-31188', type: 'WORKERS_COMP', title: 'Workers’ compensation 2025', effectiveOn: '2025-05-01', expiresOn: '2025-12-31', premiumCents: 610_00, deductibleCents: 0,
    coverages: [['Statutory benefits (Texas)', 0, 'Medical and income benefits as required by law'], ['Employer’s liability – each accident', 500_000_00]],
    status: 'RENEWED', notes: 'Bundled with the 2025 BOP.',
  },
  {
    policyNumber: 'RMI-BOP-2026-44817', type: 'BOP', title: 'Business owner’s policy 2026', effectiveOn: '2026-01-01', expiresOn: '2026-12-31', premiumCents: 3_600_00, deductibleCents: 1_000_00,
    coverages: [['General liability – each occurrence', 1_000_000_00], ['General liability – aggregate', 2_000_000_00], ['Products/completed operations aggregate', 2_000_000_00],
      ['Business personal property', 210_000_00, 'Equipment, furniture and stock'], ['Tenant improvements', 150_000_00], ['Business income', 72_000_00, '12 months actual loss sustained'],
      ['Equipment breakdown', 100_000_00], ['Spoilage', 10_000_00, 'Refrigerated stock after a covered breakdown or outage'], ['Hired & non-owned auto', 1_000_000_00]],
    status: 'PENDING_RENEWAL', document: "Business Owner's Policy 2026", renewedFrom: 'RMI-BOP-2025-31187',
    notes: 'Billed with workers’ comp in 12 monthly installments of $395. Renewal quote: $5,310 combined (+12%), valid until Dec 15.',
  },
  {
    policyNumber: 'RMI-WC-2026-44818', type: 'WORKERS_COMP', title: 'Workers’ compensation 2026', effectiveOn: '2026-01-01', expiresOn: '2026-12-31', premiumCents: 1_140_00, deductibleCents: 0,
    coverages: [['Statutory benefits (Texas)', 0, 'Medical and income benefits as required by law'], ['Employer’s liability – each accident', 500_000_00], ['Employer’s liability – disease, policy limit', 500_000_00]],
    status: 'PENDING_RENEWAL', renewedFrom: 'RMI-WC-2025-31188', notes: 'Premium based on estimated payroll; audited after year-end.',
  },
];

// ── Contracts: details added to the procurement contracts, plus new agreements ──

export interface ContractDetail { renewalDate?: IsoDay; noticeDays?: number; paymentTerms: string; totalValueCents?: number; document?: string; parties?: string }

/** Keyed by contract title. */
export const CONTRACT_DETAILS: Record<string, ContractDetail> = {
  'Retail lease – 1,500 sq ft': { noticeDays: 180, paymentTerms: 'Rent due the 1st; 5-day grace, then 5% late fee', document: 'Commercial Lease – 418 W Davis St, Suite 100', parties: `${LLC} (tenant), Davis Street Properties LLC (landlord), Tendai Moyo (limited guarantor)` },
  'Wholesale coffee supply agreement': { noticeDays: 60, paymentTerms: 'Net 15', document: 'Wholesale Coffee Supply Agreement' },
  'Daily pastry supply agreement': { noticeDays: 30, paymentTerms: 'Net 15' },
  'Dairy co-op standing order': { noticeDays: 30, paymentTerms: 'Net 15' },
  'Janitorial supply account': { paymentTerms: 'Net 30' },
  'Preventive maintenance agreement': { noticeDays: 60, paymentTerms: 'Net 30; quarterly visits billed on completion' },
  'Fixed-rate commercial electric': { noticeDays: 30, paymentTerms: 'Autopay on the 18th' },
  'Business fiber service': { noticeDays: 30, paymentTerms: 'Monthly, card on file' },
  'Business owner’s policy + workers’ comp': { renewalDate: '2027-01-01', noticeDays: 30, paymentTerms: '12 monthly installments', document: "Business Owner's Policy 2026" },
  'Bookkeeping & tax engagement letter': { noticeDays: 30, paymentTerms: 'Monthly retainer, Net 30' },
  'POS software & processing agreement': { noticeDays: 30, paymentTerms: 'Monthly subscription; processing fees netted from deposits' },
  'Social media & local ads retainer': { noticeDays: 30, paymentTerms: 'Monthly retainer, Net 15' },
  'Buildout construction contract': { paymentTerms: 'Progress payments with 10% retainage', totalValueCents: 168_400_00 },
};

export interface NewContractSeed {
  title: string;
  type: 'FINANCING' | 'SERVICE' | 'CORPORATE';
  counterparty: string;
  vendor?: string;
  startDate: IsoDay;
  endDate?: IsoDay;
  renewalDate?: IsoDay;
  noticeDays?: number;
  autoRenew: boolean;
  annualValueCents?: number;
  totalValueCents?: number;
  paymentTerms: string;
  terms: string;
  document?: string;
}

export const NEW_CONTRACTS: NewContractSeed[] = [
  {
    title: 'SBA 7(a) loan agreement', type: 'FINANCING', counterparty: 'Frontier Community Bank', startDate: '2025-03-10', endDate: '2035-03-10', autoRenew: false,
    totalValueCents: 100_000_00, paymentTerms: 'Monthly principal and interest on the 10th', terms: '$100,000 at 10.25% fixed, 10-year term; security interest in business assets; personal guarantee by the owner.',
    document: 'SBA 7(a) Loan Agreement',
  },
  {
    title: 'Equipment finance agreement', type: 'FINANCING', counterparty: 'Summit Equipment Finance', startDate: '2025-05-02', endDate: '2029-05-02', autoRenew: false,
    totalValueCents: 22_000_00, paymentTerms: 'Monthly on the 2nd', terms: '$22,000 at 8.9% over 48 months. Covers EQ-001, EQ-002 and EQ-003; lender holds first lien until paid.', document: 'Equipment Finance Agreement',
  },
  {
    title: 'Pest control service agreement', type: 'SERVICE', counterparty: 'Trinity Pest Solutions', startDate: '2025-06-01', endDate: '2026-12-31', renewalDate: '2026-12-31',
    noticeDays: 30, autoRenew: true, annualValueCents: 1_140_00, paymentTerms: '$95 per monthly visit, card on file',
    terms: 'Monthly interior and exterior service; renews for 12 months unless cancelled in writing 30 days before the anniversary.', document: 'Pest Control Service Agreement',
  },
  {
    title: 'Hood and exhaust cleaning service', type: 'SERVICE', counterparty: 'Metroplex Hood & Duct', startDate: '2025-06-15', endDate: '2027-06-14', noticeDays: 30, autoRenew: false,
    annualValueCents: 780_00, paymentTerms: '$390 per visit, Net 15', terms: 'Semiannual cleaning to NFPA 96 with certificate posted at the hood.',
  },
];

// ── New documents (fictional text) ──────────────────────────────────────────

export interface NewDocumentSeed { title: string; category: string; documentType?: string; fileName: string; issuedAt: IsoDay; expiresAt?: IsoDay; description: string; body: string }

export const NEW_DOCUMENTS: NewDocumentSeed[] = [
  {
    title: 'Company Agreement – Ember & Oak Coffee Co., LLC', category: 'FORMATION', fileName: 'company-agreement.pdf', issuedAt: '2025-01-14',
    description: 'Single-member company agreement (operating agreement).',
    body: `# Company Agreement of ${LLC}

*Fictional example document.*

**Effective date:** January 14, 2025
**Member:** Tendai Moyo, 100% membership interest

## 1. Formation
The Company was formed as a Texas limited liability company by filing a Certificate of Formation with the Texas Secretary of State.

## 2. Purpose
To operate a coffee house and related retail and catering business, and any other lawful activity.

## 3. Management
The Company is member-managed. The Member has full authority to bind the Company.

## 4. Capital contributions
The Member will contribute $85,000 in cash. Additional contributions are voluntary and recorded in the membership interest ledger.

## 5. Distributions
Distributions are made at the Member's discretion, only when the Company can still pay its debts as they come due.

## 6. Separateness
The Company keeps its own bank accounts, books and records and does not commingle funds with the Member.

## 7. Transfer and succession
On the Member's death or incapacity, the membership interest passes to the Member's designated successor.

Signed: Tendai Moyo, Member`,
  },
  {
    title: 'Membership Interest Ledger', category: 'FORMATION', fileName: 'membership-ledger.pdf', issuedAt: '2026-02-12',
    description: 'Record of members, ownership percentages and capital contributions.',
    body: `# Membership Interest Ledger – ${LLC}

*Fictional example document.*

| Date | Member | Event | Amount | Ownership after |
|---|---|---|---|---|
| 2025-01-14 | Tendai Moyo | Formation | — | 100% |
| 2025-01-22 | Tendai Moyo | Cash contribution | $85,000.00 | 100% |
| 2026-02-12 | Tendai Moyo | Additional cash contribution | $15,000.00 | 100% |

Total capital contributed: **$100,000.00** (matches account 3000 Owner Contributions).`,
  },
  {
    title: 'Assumed Name Certificate', category: 'FORMATION', fileName: 'assumed-name-certificate.pdf', issuedAt: '2025-01-28', expiresAt: '2035-01-28',
    description: 'Texas SOS Form 503 – assumed name “Ember & Oak Coffee Co.”',
    body: `# Assumed Name Certificate\n\n*Fictional example document.*\n\nEntity: ${LLC}\nAssumed name: **Ember & Oak Coffee Co.**\nCounty: Dallas\nPeriod: 10 years from filing (to January 28, 2035)`,
  },
  {
    title: 'Health Inspection Report – Pre-opening 2025', category: 'PERMIT', documentType: 'INSPECTION_REPORT', fileName: 'health-inspection-2025-05.pdf', issuedAt: '2025-05-27',
    description: 'City of Dallas pre-opening inspection: approved.',
    body: `# Pre-opening Food Establishment Inspection\n\n*Fictional example document.*\n\nDate: May 27, 2025\nResult: **Approved to operate**\n\nItems verified: hand sinks with soap and towels, three-compartment sink, dish machine final rinse 182°F, refrigeration at 38°F, approved water supply, CFM on staff.`,
  },
  {
    title: 'Health Inspection Report – March 2026', category: 'PERMIT', documentType: 'INSPECTION_REPORT', fileName: 'health-inspection-2026-03.pdf', issuedAt: '2026-03-18',
    description: 'Routine inspection, score 94, two minor violations corrected on site.',
    body: `# Routine Food Establishment Inspection\n\n*Fictional example document.*\n\nDate: March 18, 2026  ·  Score: **94 / 100**\n\n| Code | Observation | Corrected |\n|---|---|---|\n| 5-205.11 | Bar hand sink partly blocked by a milk crate | On site |\n| 3-501.17 | Cold brew batch missing a date label | On site |\n\nInspector comments: temperature logs complete; staff answered food-safety questions correctly.`,
  },
  {
    title: 'Pest Control Service Agreement', category: 'CONTRACT', fileName: 'pest-control-agreement.pdf', issuedAt: '2025-05-28', expiresAt: '2026-12-31',
    description: 'Trinity Pest Solutions monthly service; auto-renews unless cancelled 30 days before Dec 31.',
    body: `# Pest Control Service Agreement\n\n*Fictional example document.*\n\nProvider: Trinity Pest Solutions\nService: monthly interior/exterior treatment and log\nPrice: $95 per visit\nTerm: June 1, 2025 – December 31, 2026, then **automatically renews for 12 months** unless either party gives written notice at least 30 days before the renewal date.`,
  },
  {
    title: 'Workers’ Compensation Policy 2026', category: 'INSURANCE', fileName: 'wc-policy-2026.pdf', issuedAt: '2026-01-01', expiresAt: '2026-12-31',
    description: 'Redbud Mutual workers’ compensation and employer’s liability declarations.',
    body: `# Workers’ Compensation Declarations\n\n*Fictional example document.*\n\nPolicy RMI-WC-2026-44818 · Jan 1 – Dec 31, 2026\nPart One: Texas statutory benefits\nPart Two: Employer’s liability $500,000 each accident / $500,000 disease policy limit\nEstimated annual premium: $1,140 (subject to payroll audit)`,
  },
];
