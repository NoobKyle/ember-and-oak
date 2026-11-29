/** Response shapes for /api/finance. All money is integer cents. */

export interface Figures {
  revenue: number;
  expenses: number;
  netIncome: number;
  payroll: number;
}

export type AgingKey = 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90p';

export interface FinanceOverview {
  year: number;
  asOf: string;
  latestClosedMonth: { month: string; label: string; closed: boolean };
  kpis: {
    cashCents: number;
    priorCashCents: number;
    accountsPayableCents: number;
    accountsReceivableCents: number;
    totalLiabilitiesCents: number;
    month: Figures;
    priorMonth: Figures;
    ytd: Figures;
  };
  monthly: Array<Figures & { month: string; label: string; closed: boolean }>;
  annual: Array<Figures & { year: number; partial: boolean }>;
  aging: {
    payables: { totals: Record<AgingKey, number>; totalCents: number };
    receivables: { totals: Record<AgingKey, number>; totalCents: number };
  };
}

export interface LedgerAccount {
  id: string;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  subtype: string | null;
  normalBalance: 'DEBIT' | 'CREDIT';
  reportingCategory: string | null;
  parentCode: string | null;
  description: string | null;
  isActive: boolean;
  isSystem: boolean;
  balanceCents: number;
  postedLines: number;
}

export interface JournalListItem {
  id: string;
  number: string;
  date: string;
  memo: string;
  reference: string | null;
  source: string;
  status: 'DRAFT' | 'POSTED';
  totalCents: number;
  balanced: boolean;
  accounts: string[];
  lineCount: number;
  reversed: boolean;
  isReversal: boolean;
  sourceDocument: { label: string; href: string } | null;
}

export interface JournalEntryDetail {
  id: string;
  number: string;
  date: string;
  memo: string;
  reference: string | null;
  source: string;
  status: 'DRAFT' | 'POSTED';
  postedAt: string | null;
  createdBy: string;
  postedBy: string | null;
  totals: { debits: number; credits: number; difference: number };
  reversalOf: { id: string; number: string } | null;
  reversedBy: { id: string; number: string } | null;
  sourceDocument: { label: string; href: string } | null;
  lines: Array<{
    id: string;
    accountId: string;
    accountCode: string;
    accountName: string;
    debitCents: number;
    creditCents: number;
    memo: string | null;
    vendor: { id: string; name: string } | null;
    employee: { id: string; name: string } | null;
  }>;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BillSummary {
  id: string;
  billNumber: string;
  vendor: { id: string; name: string; paymentTerms: string };
  description: string;
  memo: string | null;
  issueDate: string;
  dueDate: string;
  amountCents: number;
  paidCents: number;
  balanceCents: number;
  status: 'DRAFT' | 'OPEN' | 'PARTIAL' | 'PAID' | 'VOID';
  isOverdue: boolean;
  daysPastDue: number;
  paidOn: string | null;
}

interface LinkedEntry {
  id: string;
  number: string;
  date: string;
  memo: string;
}

export interface PaymentRecord {
  id: string;
  date: string;
  amountCents: number;
  method: string;
  reference: string | null;
  entryId: string;
}

export interface BillDetail extends BillSummary {
  approvedBy: string | null;
  matchStatus: 'NOT_REQUIRED' | 'MATCHED' | 'EXCEPTION' | 'OVERRIDDEN';
  openMatchIssues: Array<{ type: string; message: string }>;
  purchaseOrder: { id: string; poNumber: string } | null;
  lines: Array<{ id: string; accountId: string; accountCode: string; accountName: string; description: string; amountCents: number }>;
  payments: PaymentRecord[];
  entries: LinkedEntry[];
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  customer: { id: string; name: string };
  description: string;
  memo: string | null;
  issueDate: string;
  dueDate: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  status: 'DRAFT' | 'OPEN' | 'PARTIAL' | 'PAID' | 'VOID';
  isOverdue: boolean;
  daysPastDue: number;
  paidOn: string | null;
}

export interface InvoiceDetail extends InvoiceSummary {
  customerDetail: { contactName: string | null; email: string | null; paymentTerms: string };
  lines: Array<{ id: string; accountId: string; accountCode: string; accountName: string; description: string; quantityMilli: number; unitPriceCents: number; amountCents: number; taxable: boolean }>;
  payments: PaymentRecord[];
  entries: LinkedEntry[];
}

export interface Customer {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  paymentTerms: string;
  status: string;
  notes: string | null;
  openBalanceCents: number;
  overdueCents: number;
  invoiceCount: number;
  lifetimeSalesCents: number;
}

export interface AgingReport {
  asOf: string;
  buckets: Array<{ key: AgingKey; label: string }>;
  rows: Array<{ name: string; vendorId?: string; customerId?: string; buckets: Record<AgingKey, number>; totalCents: number }>;
  totals: Record<AgingKey, number>;
  totalCents: number;
}

export interface Period {
  id: string;
  month: string;
  label: string;
  status: 'OPEN' | 'CLOSED' | 'REVIEWED';
  closedOn: string | null;
  reviewedOn: string | null;
  notes: string | null;
  postedEntries: number;
  draftEntries: number;
}

export interface DepreciationSchedule {
  throughMonth: string;
  assets: Array<{
    assetId: string; assetTag: string; name: string; category: string; inService: string; costCents: number; salvageCents: number;
    usefulLifeMonths: number; monthlyCents: number; monthsDepreciated: number; accumulatedCents: number; bookValueCents: number;
  }>;
  totals: { costCents: number; accumulatedCents: number; bookValueCents: number; monthlyCents: number };
}

// ── Reports ───────────────────────────────────────────────────────────────

export interface IncomeStatement {
  range: { from: string; to: string };
  columns: Array<{ key: string; label: string; from: string; to: string }>;
  sections: Array<{ key: string; label: string; rows: Array<{ code: string; name: string; category: string | null; amounts: number[] }>; totals: number[] }>;
  grossProfit: number[];
  operatingIncome: number[];
  netIncome: number[];
}

export interface BalanceLine {
  code: string;
  name: string;
  category: string | null;
  amountCents: number;
}

export interface BalanceSheet {
  asOf: string;
  assets: { current: BalanceLine[]; longTerm: BalanceLine[]; totalCurrent: number; total: number };
  liabilities: { current: BalanceLine[]; longTerm: BalanceLine[]; totalCurrent: number; total: number };
  equity: { lines: BalanceLine[]; total: number };
  totalLiabilitiesAndEquity: number;
  difference: number;
  balanced: boolean;
}

export interface CashFlowStatement {
  range: { from: string; to: string };
  sections: Array<{ key: 'operating' | 'investing' | 'financing'; label: string; items: Array<{ label: string; amountCents: number }>; totalCents: number }>;
  nonCash: Array<{ label: string; amountCents: number }>;
  netChangeCents: number;
  beginningCashCents: number;
  endingCashCents: number;
  reconciles: boolean;
  netIncomeCents: number;
}

export interface TrialBalance {
  asOf: string;
  rows: Array<{ code: string; name: string; type: string; debitCents: number; creditCents: number }>;
  totalDebits: number;
  totalCredits: number;
  balanced: boolean;
}

export interface GeneralLedger {
  range: { from: string; to: string };
  truncated: boolean;
  accounts: Array<{
    accountId: string; code: string; name: string; normalBalance: string;
    openingCents: number; closingCents: number; debitsCents: number; creditsCents: number;
    lines: Array<{ entryId: string; number: string; date: string; memo: string; reference: string | null; vendor: string | null; debitCents: number; creditCents: number; balanceCents: number }>;
  }>;
}

export interface ExpenseReport {
  range: { from: string; to: string };
  revenueCents: number;
  totalCents: number;
  accounts: Array<{ code: string; name: string; category: string; group: string | null; amountCents: number }>;
  categories: Array<{ category: string; amountCents: number }>;
  vendors: Array<{ vendorId: string; name: string; amountCents: number }>;
}

export interface VarianceRow {
  accountId: string;
  code: string;
  name: string;
  type: string;
  category: string | null;
  budgetCents: number;
  actualCents: number;
  varianceCents: number;
  favorable: boolean;
  ratio: number | null;
}

interface VarianceTotal {
  budgetCents: number;
  actualCents: number;
  varianceCents: number;
  favorable: boolean;
  ratio: number | null;
}

export interface BudgetVsActual {
  budget: { id: string; name: string; fiscalYear: number; status: string };
  range: { fromMonth: string; toMonth: string };
  revenue: VarianceRow[];
  expenses: VarianceRow[];
  totals: { revenue: VarianceTotal; expenses: VarianceTotal; netIncome: VarianceTotal };
}

export interface BudgetSummary {
  id: string;
  name: string;
  fiscalYear: number;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  notes: string | null;
  revenueTargetCents: number;
  expenseLimitCents: number;
  lineCount: number;
}

export interface BudgetGrid {
  id: string;
  name: string;
  fiscalYear: number;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  notes: string | null;
  months: Array<{ month: string; label: string }>;
  rows: Array<{ accountId: string; code: string; name: string; type: string; category: string | null; months: number[]; totalCents: number }>;
  totals: { revenue: number[]; expenses: number[]; netIncome: number[] };
}

// ── Banking ───────────────────────────────────────────────────────────────

export interface BankAccount {
  id: string;
  code: string;
  name: string;
  bookBalanceCents: number;
  unmatchedCount: number;
  lastReconciled: { id: string; statementDate: string } | null;
  inProgress: { id: string; statementDate: string } | null;
}

export interface BankTransaction {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  reference: string | null;
  status: 'UNMATCHED' | 'MATCHED' | 'IGNORED';
  importBatch: string | null;
  match: { lineId: string; entryId: string; number: string; date: string; memo: string } | null;
}

export interface BookLine {
  lineId: string;
  entryId: string;
  number: string;
  date: string;
  memo: string;
  amountCents: number;
  daysApart?: number;
}

export interface ReconciliationSummary {
  id: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  statementDate: string;
  completedAt: string | null;
  account: { id: string; code: string; name: string };
  statementBalanceCents: number;
  depositsInTransit: BookLine[];
  outstandingPayments: BookLine[];
  depositsInTransitCents: number;
  outstandingPaymentsCents: number;
  adjustedBankBalanceCents: number;
  bookBalanceCents: number;
  unrecordedBankItems: Array<{ id: string; date: string; description: string; amountCents: number }>;
  differenceCents: number;
  clearedCount: number;
  canComplete: boolean;
}

export interface ReconciliationListItem {
  id: string;
  account: { id: string; code: string; name: string };
  statementDate: string;
  statementBalanceCents: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  completedAt: string | null;
}
