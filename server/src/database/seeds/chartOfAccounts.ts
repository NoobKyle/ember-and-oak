import type { LedgerAccountType, NormalBalance } from '@ember/shared';

interface AccountSeed {
  code: string;
  name: string;
  type: LedgerAccountType;
  subtype: string;
  normalBalance: NormalBalance;
  reportingCategory: string;
  description?: string;
  parentCode?: string;
  /** Control accounts used by automated postings; cannot be deactivated. */
  isSystem?: boolean;
}

interface Options {
  description?: string;
  normal?: NormalBalance;
  parent?: string;
  system?: boolean;
}

const a = (code: string, name: string, type: LedgerAccountType, subtype: string, reportingCategory: string, o: Options = {}): AccountSeed => ({
  code,
  name,
  type,
  subtype,
  reportingCategory,
  description: o.description,
  parentCode: o.parent,
  isSystem: o.system ?? false,
  normalBalance: o.normal ?? (type === 'ASSET' || type === 'EXPENSE' ? 'DEBIT' : 'CREDIT'),
});

export const CHART_OF_ACCOUNTS = [
  // ── Assets ─────────────────────────────────────────────────────────────
  a('1000', 'Business Checking', 'ASSET', 'CASH', 'Cash', { description: 'Frontier Community Bank operating account', system: true }),
  a('1010', 'Business Savings', 'ASSET', 'CASH', 'Cash', { description: 'Frontier Community Bank reserve savings', system: true }),
  a('1100', 'Accounts Receivable', 'ASSET', 'RECEIVABLE', 'Accounts receivable', { description: 'Invoiced catering customers', system: true }),
  a('1200', 'Inventory', 'ASSET', 'INVENTORY', 'Inventory', { description: 'Coffee, dairy, food, packaging and beverage supplies on hand', system: true }),
  a('1300', 'Prepaid Insurance', 'ASSET', 'PREPAID', 'Prepaid expenses'),
  a('1400', 'Security Deposit', 'ASSET', 'OTHER_ASSET', 'Deposits', { description: 'Lease security deposit held by landlord' }),
  a('1500', 'Equipment', 'ASSET', 'FIXED_ASSET', 'Equipment'),
  a('1510', 'Furniture & Fixtures', 'ASSET', 'FIXED_ASSET', 'Furniture and fixtures'),
  a('1520', 'Computers & POS', 'ASSET', 'FIXED_ASSET', 'Equipment'),
  a('1530', 'Leasehold Improvements', 'ASSET', 'FIXED_ASSET', 'Leasehold improvements'),
  a('1590', 'Accumulated Depreciation', 'ASSET', 'CONTRA_ASSET', 'Accumulated depreciation', { description: 'Contra-asset for all fixed assets', normal: 'CREDIT', system: true }),
  // ── Liabilities ────────────────────────────────────────────────────────
  a('2000', 'Accounts Payable', 'LIABILITY', 'CURRENT_LIABILITY', 'Accounts payable', { system: true }),
  a('2050', 'Business Credit Card', 'LIABILITY', 'CURRENT_LIABILITY', 'Business credit card', { description: 'Frontier Business Visa, paid in full monthly', system: true }),
  a('2100', 'Sales Tax Payable', 'LIABILITY', 'CURRENT_LIABILITY', 'Sales tax payable', { description: 'Collected sales tax owed to the Texas Comptroller', system: true }),
  a('2200', 'Accrued Payroll', 'LIABILITY', 'CURRENT_LIABILITY', 'Payroll liabilities', { description: 'Net wages earned but not yet paid', system: true }),
  a('2210', 'Federal Payroll Taxes Payable', 'LIABILITY', 'CURRENT_LIABILITY', 'Payroll liabilities', { description: 'FICA (both halves) and federal withholding', parent: '2200', system: true }),
  a('2220', 'Unemployment Taxes Payable', 'LIABILITY', 'CURRENT_LIABILITY', 'Payroll liabilities', { description: 'FUTA and Texas SUTA', parent: '2200', system: true }),
  a('2500', 'SBA Loan Payable', 'LIABILITY', 'LONG_TERM_LIABILITY', 'Long-term debt', { description: 'Frontier Community Bank SBA 7(a)' }),
  a('2510', 'Equipment Financing Payable', 'LIABILITY', 'LONG_TERM_LIABILITY', 'Equipment financing', { description: 'Summit Equipment Finance' }),
  // ── Equity ─────────────────────────────────────────────────────────────
  a('3000', 'Owner Contributions', 'EQUITY', 'CONTRIBUTED_CAPITAL', 'Owner contributions', { system: true }),
  a('3100', 'Owner Distributions', 'EQUITY', 'DISTRIBUTIONS', 'Owner distributions', { normal: 'DEBIT', system: true }),
  a('3900', 'Retained Earnings', 'EQUITY', 'RETAINED_EARNINGS', 'Retained earnings', { description: 'Cumulative net income; computed on the balance sheet', system: true }),
  // ── Revenue ────────────────────────────────────────────────────────────
  a('4000', 'Coffee & Beverage Sales', 'REVENUE', 'OPERATING_REVENUE', 'Coffee sales'),
  a('4010', 'Food Sales', 'REVENUE', 'OPERATING_REVENUE', 'Food sales'),
  a('4020', 'Retail Sales', 'REVENUE', 'OPERATING_REVENUE', 'Other operating revenue', { description: 'Whole-bean coffee and merchandise', parent: '4090' }),
  a('4030', 'Catering Sales', 'REVENUE', 'OPERATING_REVENUE', 'Other operating revenue', { description: 'Invoiced office catering (NET 30)', parent: '4090' }),
  a('4090', 'Other Operating Revenue', 'REVENUE', 'OPERATING_REVENUE', 'Other operating revenue', { description: 'Gift-card breakage, event fees and other income from operations' }),
  a('4910', 'Interest Income', 'REVENUE', 'OTHER_INCOME', 'Other income', { description: 'Savings account interest' }),
  // ── Cost of goods sold ─────────────────────────────────────────────────
  a('5000', 'COGS – Coffee & Tea', 'EXPENSE', 'COGS', 'Inventory costs'),
  a('5010', 'COGS – Dairy & Alt Milk', 'EXPENSE', 'COGS', 'Inventory costs'),
  a('5020', 'COGS – Food & Pastry', 'EXPENSE', 'COGS', 'Inventory costs'),
  a('5030', 'COGS – Packaging & Disposables', 'EXPENSE', 'COGS', 'Inventory costs'),
  a('5040', 'COGS – Syrups & Beverage Supplies', 'EXPENSE', 'COGS', 'Inventory costs'),
  a('5050', 'Inventory Shrinkage & Spoilage', 'EXPENSE', 'COGS', 'Inventory costs', { description: 'Damaged, expired and count-variance inventory written off' }),
  // ── Operating expenses ─────────────────────────────────────────────────
  a('6000', 'Wages & Salaries', 'EXPENSE', 'PAYROLL', 'Payroll', { system: true }),
  a('6010', 'Employer Payroll Taxes', 'EXPENSE', 'PAYROLL', 'Employer payroll taxes', { system: true }),
  a('6100', 'Rent', 'EXPENSE', 'OCCUPANCY', 'Rent'),
  a('6110', 'CAM / NNN Charges', 'EXPENSE', 'OCCUPANCY', 'Rent', { description: 'Property tax, insurance and common-area pass-through' }),
  a('6200', 'Utilities', 'EXPENSE', 'OCCUPANCY', 'Utilities', { description: 'Electric, water and gas' }),
  a('6210', 'Internet & Phone', 'EXPENSE', 'OPERATING', 'Utilities'),
  a('6300', 'Insurance', 'EXPENSE', 'OPERATING', 'Insurance'),
  a('6400', 'Repairs & Maintenance', 'EXPENSE', 'OPERATING', 'Maintenance'),
  a('6410', 'Cleaning & Janitorial Supplies', 'EXPENSE', 'OPERATING', 'Supplies'),
  a('6500', 'Marketing & Advertising', 'EXPENSE', 'OPERATING', 'Marketing'),
  a('6600', 'Professional Fees', 'EXPENSE', 'OPERATING', 'Professional services', { description: 'Bookkeeping, tax preparation and legal' }),
  a('6700', 'Merchant Processing Fees', 'EXPENSE', 'OPERATING', 'Bank fees'),
  a('6710', 'Software & Subscriptions', 'EXPENSE', 'OPERATING', 'Software subscriptions'),
  a('6720', 'Bank Fees', 'EXPENSE', 'OPERATING', 'Bank fees'),
  a('6800', 'Licenses & Permits', 'EXPENSE', 'OPERATING', 'Licenses and permits'),
  a('6850', 'Startup & Organization Costs', 'EXPENSE', 'OPERATING', 'Startup costs'),
  a('6900', 'Depreciation & Amortization', 'EXPENSE', 'NON_CASH', 'Depreciation', { system: true }),
  a('6960', 'Smallwares & Supplies', 'EXPENSE', 'OPERATING', 'Supplies'),
  // ── Other expense ──────────────────────────────────────────────────────
  a('7000', 'Interest Expense', 'EXPENSE', 'OTHER_EXPENSE', 'Interest'),
] as const satisfies readonly AccountSeed[];

export type AccountCode = (typeof CHART_OF_ACCOUNTS)[number]['code'];
