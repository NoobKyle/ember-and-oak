/**
 * Single source of truth for enumerated string values stored in the database.
 * SQLite has no native enum type, so Prisma stores these as strings and the
 * Zod schemas enforce the allowed values at the API boundary.
 */

export const RECORD_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

// ── Company ────────────────────────────────────────────────────────────────
export const ENTITY_TYPES = ['LLC', 'SOLE_PROPRIETORSHIP', 'S_CORP', 'C_CORP', 'PARTNERSHIP'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const OWNERSHIP_TYPES = ['SINGLE_MEMBER', 'MULTI_MEMBER'] as const;
export type OwnershipType = (typeof OWNERSHIP_TYPES)[number];

export const ACCOUNTING_METHODS = ['ACCRUAL', 'CASH'] as const;
export type AccountingMethod = (typeof ACCOUNTING_METHODS)[number];

// ── People ─────────────────────────────────────────────────────────────────
export const USER_ROLES = ['OWNER', 'MANAGER', 'STAFF', 'ACCOUNTANT'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'INVITED', 'DISABLED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const EMPLOYEE_STATUSES = ['ACTIVE', 'ON_LEAVE', 'TERMINATED'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'SEASONAL'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

/** OWNER_DRAW: single-member LLC owners are paid through distributions, not W-2 payroll. */
export const PAY_TYPES = ['HOURLY', 'SALARY', 'OWNER_DRAW'] as const;
export type PayType = (typeof PAY_TYPES)[number];

// ── Vendors ────────────────────────────────────────────────────────────────
export const VENDOR_CATEGORIES = [
  'COFFEE',
  'DAIRY',
  'FOOD',
  'BEVERAGE_SUPPLIES',
  'PACKAGING',
  'CLEANING',
  'EQUIPMENT_MAINTENANCE',
  'EQUIPMENT_SUPPLY',
  'CONSTRUCTION',
  'UTILITIES',
  'INTERNET',
  'INSURANCE',
  'PROFESSIONAL_SERVICES',
  'RENT',
  'SOFTWARE',
  'MARKETING',
  'OTHER',
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

export const PAYMENT_TERMS = ['DUE_ON_RECEIPT', 'NET_7', 'NET_15', 'NET_30', 'NET_45', 'COD', 'AUTOPAY'] as const;
export type PaymentTerms = (typeof PAYMENT_TERMS)[number];

export const CONTRACT_STATUSES = ['ACTIVE', 'PENDING_RENEWAL', 'MONTH_TO_MONTH', 'EXPIRED', 'NONE'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

// ── Documents, notifications, audit ────────────────────────────────────────
export const DOCUMENT_CATEGORIES = [
  'CONTRACT',
  'INVOICE',
  'LICENSE',
  'PERMIT',
  'INSURANCE',
  'POLICY',
  'HR',
  'FORMATION',
  'TAX',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const NOTIFICATION_TYPES = ['INFO', 'WARNING', 'ALERT', 'TASK'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const AUDIT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'EXPORT', 'SYSTEM'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// ── Assets ─────────────────────────────────────────────────────────────────
export const ASSET_CATEGORIES = [
  'ESPRESSO_EQUIPMENT',
  'GRINDER',
  'BREWING_EQUIPMENT',
  'REFRIGERATION',
  'DISHWASHING',
  'FURNITURE',
  'COMPUTER',
  'POS',
  'SECURITY',
  'LEASEHOLD_IMPROVEMENT',
  'OTHER',
] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const ASSET_STATUSES = ['IN_SERVICE', 'UNDER_REPAIR', 'RETIRED', 'DISPOSED'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_CONDITIONS = ['EXCELLENT', 'GOOD', 'FAIR', 'POOR'] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

// ── Accounting ─────────────────────────────────────────────────────────────
export const LEDGER_ACCOUNT_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const;
export type LedgerAccountType = (typeof LEDGER_ACCOUNT_TYPES)[number];

export const NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;
export type NormalBalance = (typeof NORMAL_BALANCES)[number];

export const JOURNAL_SOURCES = [
  'MANUAL',
  'REVERSAL',
  'OPENING',
  'SALES',
  'PAYROLL',
  'PAYROLL_TAX',
  'BILL',
  'BILL_PAYMENT',
  'LOAN',
  'DEPRECIATION',
  'INVENTORY',
  'SALES_TAX',
  'MERCHANT_FEES',
  'EQUITY',
  'ADJUSTMENT',
] as const;
export type JournalSource = (typeof JOURNAL_SOURCES)[number];

export const JOURNAL_STATUSES = ['DRAFT', 'POSTED'] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

/** DRAFT → OPEN (approved/issued and posted) → PARTIAL → PAID, or VOID. Overdue is derived from the due date. */
export const BILL_STATUSES = ['DRAFT', 'OPEN', 'PARTIAL', 'PAID', 'VOID'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const LOAN_TYPES = ['SBA_7A', 'EQUIPMENT_FINANCING', 'LINE_OF_CREDIT', 'TERM_LOAN'] as const;
export type LoanType = (typeof LOAN_TYPES)[number];

export const LOAN_STATUSES = ['ACTIVE', 'PAID_OFF', 'DEFAULTED'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const LOAN_PAYMENT_STATUSES = ['SCHEDULED', 'PAID', 'LATE', 'MISSED'] as const;
export type LoanPaymentStatus = (typeof LOAN_PAYMENT_STATUSES)[number];

export const PAYROLL_RUN_STATUSES = ['DRAFT', 'APPROVED', 'PAID'] as const;
export type PayrollRunStatus = (typeof PAYROLL_RUN_STATUSES)[number];

// ── Timeline ───────────────────────────────────────────────────────────────
export const COMPANY_EVENT_TYPES = ['MILESTONE', 'FINANCIAL', 'OPERATIONS', 'HR', 'VENDOR', 'ISSUE'] as const;
export type CompanyEventType = (typeof COMPANY_EVENT_TYPES)[number];

// ── Receivables ────────────────────────────────────────────────────────────
export const INVOICE_STATUSES = ['DRAFT', 'OPEN', 'PARTIAL', 'PAID', 'VOID'] as const;

export const PAYMENT_METHODS = ['ACH', 'CHECK', 'CARD', 'CASH'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const BUDGET_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type BudgetStatus = (typeof BUDGET_STATUSES)[number];

export const BANK_TXN_STATUSES = ['UNMATCHED', 'MATCHED', 'IGNORED'] as const;
export type BankTxnStatus = (typeof BANK_TXN_STATUSES)[number];

export const RECONCILIATION_STATUSES = ['IN_PROGRESS', 'COMPLETED'] as const;
export type ReconciliationStatus = (typeof RECONCILIATION_STATUSES)[number];
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

// ── Operations & compliance ────────────────────────────────────────────────
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const MAINTENANCE_STATUSES = ['OPEN', 'SCHEDULED', 'COMPLETED', 'CANCELLED'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const COMPLIANCE_CATEGORIES = ['TAX', 'PERMIT', 'INSURANCE', 'LICENSE', 'LABOR', 'CORPORATE'] as const;
export type ComplianceCategory = (typeof COMPLIANCE_CATEGORIES)[number];

export const COMPLIANCE_STATUSES = ['UPCOMING', 'COMPLETED', 'WAIVED'] as const;
export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number];

export const PERIOD_STATUSES = ['OPEN', 'CLOSED', 'REVIEWED'] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];
