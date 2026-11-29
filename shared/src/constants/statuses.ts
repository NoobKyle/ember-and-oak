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

export const EMPLOYEE_STATUSES = ['ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'TERMINATED'] as const;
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
  'FREEZER',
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

/** Maintenance request workflow: OPEN → ASSIGNED → IN_PROGRESS ⇄ WAITING_PARTS → RESOLVED → CLOSED. */
export const MAINTENANCE_STATUSES = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS', 'RESOLVED', 'CLOSED', 'CANCELLED'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const COMPLIANCE_CATEGORIES = ['TAX', 'PERMIT', 'INSURANCE', 'LICENSE', 'LABOR', 'CORPORATE'] as const;
export type ComplianceCategory = (typeof COMPLIANCE_CATEGORIES)[number];

export const COMPLIANCE_STATUSES = ['UPCOMING', 'COMPLETED', 'WAIVED'] as const;
export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number];

export const PERIOD_STATUSES = ['OPEN', 'CLOSED', 'REVIEWED'] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

// ── Human resources ────────────────────────────────────────────────────────
export const FLSA_STATUSES = ['EXEMPT', 'NON_EXEMPT'] as const;
export type FlsaStatus = (typeof FLSA_STATUSES)[number];

export const EMPLOYMENT_EVENT_TYPES = ['HIRE', 'PROMOTION', 'COMPENSATION_CHANGE', 'STATUS_CHANGE', 'DEPARTMENT_CHANGE', 'TERMINATION', 'REVIEW'] as const;
export type EmploymentEventType = (typeof EMPLOYMENT_EVENT_TYPES)[number];

export const CHECKLIST_KINDS = ['ONBOARDING', 'OFFBOARDING'] as const;
export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];

export const TIME_ENTRY_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type TimeEntryStatus = (typeof TIME_ENTRY_STATUSES)[number];

export const LEAVE_TYPES = ['VACATION', 'SICK', 'PERSONAL', 'UNPAID'] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_STATUSES = ['PENDING', 'APPROVED', 'DENIED', 'CANCELLED'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const HR_DOCUMENT_TYPES = [
  'EMPLOYMENT_AGREEMENT',
  'JOB_DESCRIPTION',
  'HANDBOOK',
  'HANDBOOK_ACK',
  'ONBOARDING',
  'PERFORMANCE_REVIEW',
  'TRAINING',
  'DISCIPLINARY',
] as const;
export type HrDocumentType = (typeof HR_DOCUMENT_TYPES)[number];

export const TERMINATION_TYPES = ['VOLUNTARY', 'INVOLUNTARY'] as const;
export type TerminationType = (typeof TERMINATION_TYPES)[number];

export const SHIFT_STATIONS = ['Bar', 'Register', 'Prep', 'Floor', 'Opening', 'Closing', 'Office', 'Catering'] as const;

// ── Procurement ─────────────────────────────────────────────────────────────

export const VENDOR_STATUSES = ['ACTIVE', 'ON_HOLD', 'INACTIVE'] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

export const VENDOR_CONTRACT_TYPES = ['SUPPLY', 'SERVICE', 'LEASE', 'UTILITY', 'INSURANCE', 'SOFTWARE', 'FINANCING', 'CORPORATE'] as const;
export type VendorContractType = (typeof VENDOR_CONTRACT_TYPES)[number];

export const PURCHASE_REQUEST_STATUSES = ['SUBMITTED', 'APPROVED', 'REJECTED', 'CONVERTED'] as const;
export type PurchaseRequestStatus = (typeof PURCHASE_REQUEST_STATUSES)[number];

export const PURCHASE_ORDER_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const MATCH_STATUSES = ['NOT_REQUIRED', 'MATCHED', 'EXCEPTION', 'OVERRIDDEN'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const MATCH_ISSUE_TYPES = ['PRICE', 'QUANTITY', 'DUPLICATE', 'MISSING_PO'] as const;
export type MatchIssueType = (typeof MATCH_ISSUE_TYPES)[number];

export const MATCH_RESOLUTIONS = ['OPEN', 'ACCEPTED', 'CORRECTED'] as const;
export type MatchResolution = (typeof MATCH_RESOLUTIONS)[number];

// ── Inventory & fixed assets ────────────────────────────────────────────────

export const INVENTORY_CATEGORIES = ['COFFEE_TEA', 'DAIRY', 'FOOD', 'PACKAGING', 'BEVERAGE_SUPPLIES', 'CLEANING'] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const INVENTORY_VALUATIONS = ['ASSET', 'EXPENSED'] as const;
export type InventoryValuation = (typeof INVENTORY_VALUATIONS)[number];

export const STORAGE_LOCATION_TYPES = ['DRY', 'REFRIGERATED', 'FROZEN', 'BAR', 'RETAIL', 'JANITORIAL'] as const;

export const INVENTORY_TXN_TYPES = ['OPENING', 'RECEIPT', 'CONSUMPTION', 'ADJUSTMENT', 'DAMAGE', 'EXPIRED', 'TRANSFER', 'COST_ADJUSTMENT'] as const;
export type InventoryTxnType = (typeof INVENTORY_TXN_TYPES)[number];

export const INVENTORY_ALERT_TYPES = ['LOW_STOCK', 'REORDER', 'UNUSUAL_CONSUMPTION', 'EXPIRED', 'DISCREPANCY'] as const;
export type InventoryAlertType = (typeof INVENTORY_ALERT_TYPES)[number];

export const DEPRECIATION_METHODS = ['STRAIGHT_LINE'] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

export const MAINTENANCE_TYPES = ['REQUEST', 'PREVENTIVE', 'REPAIR', 'INSPECTION', 'WARRANTY_CLAIM'] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const INSPECTION_RESULTS = ['PASS', 'NEEDS_ATTENTION', 'FAIL'] as const;
export type InspectionResult = (typeof INSPECTION_RESULTS)[number];

export const WARRANTY_CLAIM_STATUSES = ['FILED', 'APPROVED', 'DENIED'] as const;
export type WarrantyClaimStatus = (typeof WARRANTY_CLAIM_STATUSES)[number];

export const MAINTENANCE_COST_METHODS = ['VENDOR_BILL', 'CARD', 'WARRANTY', 'NONE'] as const;
export type MaintenanceCostMethod = (typeof MAINTENANCE_COST_METHODS)[number];

// ── Operations (chunk 8) ────────────────────────────────────────────────────

/** Maintenance statuses that still need work. */
export const MAINTENANCE_OPEN_STATUSES = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] as const;

export const SOP_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'ARCHIVED'] as const;
export type SopStatus = (typeof SOP_STATUSES)[number];

export const SOP_REVISION_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'SUPERSEDED', 'REJECTED'] as const;
export type SopRevisionStatus = (typeof SOP_REVISION_STATUSES)[number];

export const OPS_CHECKLIST_KINDS = ['OPENING', 'CLOSING', 'CLEANING', 'EQUIPMENT_INSPECTION'] as const;
export type OpsChecklistKind = (typeof OPS_CHECKLIST_KINDS)[number];

export const CHECKLIST_FREQUENCIES = ['DAILY', 'WEEKLY'] as const;
export const CHECKLIST_INPUT_TYPES = ['CHECK', 'TEMPERATURE', 'NUMBER', 'TEXT'] as const;
export type ChecklistInputType = (typeof CHECKLIST_INPUT_TYPES)[number];

export const CHECKLIST_RUN_STATUSES = ['OPEN', 'COMPLETED', 'MISSED'] as const;
export type ChecklistRunStatus = (typeof CHECKLIST_RUN_STATUSES)[number];

export const OPS_TASK_STATUSES = ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const;
export type OpsTaskStatus = (typeof OPS_TASK_STATUSES)[number];

export const OPS_TASK_SOURCES = ['MANUAL', 'INCIDENT', 'CHECKLIST', 'SOP_REVIEW', 'MAINTENANCE'] as const;
export type OpsTaskSource = (typeof OPS_TASK_SOURCES)[number];

export const INCIDENT_CATEGORIES = ['INJURY', 'FOOD_SAFETY', 'CUSTOMER', 'PROPERTY_DAMAGE', 'EQUIPMENT', 'SECURITY', 'CASH_HANDLING', 'OTHER'] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];

export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ['OPEN', 'INVESTIGATING', 'ACTION_REQUIRED', 'CLOSED'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_PERSON_ROLES = ['EMPLOYEE', 'CUSTOMER', 'VENDOR', 'WITNESS'] as const;
export type IncidentPersonRole = (typeof INCIDENT_PERSON_ROLES)[number];

// ── Legal & compliance (chunk 8) ───────────────────────────────────────────

export const LEGAL_RECORD_KINDS = ['CORPORATE', 'PERMIT', 'LICENSE', 'EMPLOYER', 'TAX'] as const;
export type LegalRecordKind = (typeof LEGAL_RECORD_KINDS)[number];

export const LEGAL_RECORD_STATUSES = ['ACTIVE', 'PENDING', 'EXPIRED', 'SUPERSEDED'] as const;
export type LegalRecordStatus = (typeof LEGAL_RECORD_STATUSES)[number];

export const RENEWAL_CADENCES = ['ANNUAL', 'BIENNIAL', 'FIVE_YEARS', 'NONE'] as const;
export type RenewalCadence = (typeof RENEWAL_CADENCES)[number];

export const REG_INSPECTION_TYPES = ['ROUTINE', 'PRE_OPENING', 'FOLLOW_UP', 'FIRE', 'COMPLAINT'] as const;
export type RegInspectionType = (typeof REG_INSPECTION_TYPES)[number];

export const REG_INSPECTION_RESULTS = ['PASS', 'PASS_WITH_VIOLATIONS', 'FAIL'] as const;
export type RegInspectionResult = (typeof REG_INSPECTION_RESULTS)[number];

export const INSURANCE_POLICY_TYPES = ['BOP', 'GENERAL_LIABILITY', 'PROPERTY', 'WORKERS_COMP', 'UMBRELLA', 'CYBER'] as const;
export type InsurancePolicyType = (typeof INSURANCE_POLICY_TYPES)[number];

export const INSURANCE_POLICY_STATUSES = ['ACTIVE', 'PENDING_RENEWAL', 'RENEWED', 'EXPIRED'] as const;
export type InsurancePolicyStatus = (typeof INSURANCE_POLICY_STATUSES)[number];

export const COMPLIANCE_KINDS = ['FILING', 'RENEWAL', 'INSPECTION', 'REVIEW'] as const;
export type ComplianceKind = (typeof COMPLIANCE_KINDS)[number];

/** Due-date rules for recurring filings (see server compliance/schedule.ts). */
export const FILING_RULES = ['DAY_15', 'DAY_20', 'QUARTER_END_PLUS_1', 'ANNUAL_FIXED'] as const;
export type FilingRule = (typeof FILING_RULES)[number];

/** Where a compliance-calendar entry comes from. */
export const CALENDAR_SOURCES = ['FILING', 'LEGAL_RECORD', 'INSURANCE', 'CONTRACT', 'INSPECTION', 'MAINTENANCE', 'SOP_REVIEW'] as const;
export type CalendarSource = (typeof CALENDAR_SOURCES)[number];

/** Reminder stage for a dated obligation, from furthest to most urgent. */
export const REMINDER_STAGES = ['NONE', 'UPCOMING', 'DUE_SOON', 'DUE_TODAY', 'OVERDUE', 'DONE'] as const;
export type ReminderStage = (typeof REMINDER_STAGES)[number];
