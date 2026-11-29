import type {
  AccountFormInput,
  BillFormInput,
  InvoiceFormInput,
  JournalEntryInput,
  PaymentFormInput,
} from '@ember/shared';
import type {
  AgingReport,
  BalanceSheet,
  BankAccount,
  BankTransaction,
  BillDetail,
  BillSummary,
  BookLine,
  BudgetGrid,
  BudgetSummary,
  BudgetVsActual,
  CashFlowStatement,
  Customer,
  DepreciationSchedule,
  ExpenseReport,
  FinanceOverview,
  GeneralLedger,
  IncomeStatement,
  InvoiceDetail,
  InvoiceSummary,
  JournalEntryDetail,
  JournalListItem,
  LedgerAccount,
  Paged,
  Period,
  ReconciliationListItem,
  ReconciliationSummary,
  TrialBalance,
} from '@/features/finance/types';
import { apiClient, buildUrl } from './apiClient';

type Query = Record<string, string | number | boolean | undefined | null>;

const base = '/finance';

export const financeService = {
  overview: (year?: number) => apiClient.get<FinanceOverview>(`${base}/overview`, { query: { year } }),

  // Chart of accounts
  accounts: (query: Query = {}) => apiClient.get<LedgerAccount[]>(`${base}/accounts`, { query }),
  createAccount: (input: AccountFormInput) => apiClient.post<LedgerAccount>(`${base}/accounts`, input),
  updateAccount: (id: string, input: Partial<AccountFormInput>) => apiClient.patch<LedgerAccount>(`${base}/accounts/${id}`, input),
  setAccountActive: (id: string, active: boolean) => apiClient.post<LedgerAccount>(`${base}/accounts/${id}/${active ? 'activate' : 'deactivate'}`),

  // Journal
  journal: async (query: Query) => {
    const res = await apiClient.get<{ data: JournalListItem[]; meta: { total: number; page: number; pageSize: number } }>(`${base}/journal`, { query, raw: true });
    return { items: res.data, ...res.meta } as Paged<JournalListItem>;
  },
  entry: (id: string) => apiClient.get<JournalEntryDetail>(`${base}/journal/${id}`),
  createEntry: (input: JournalEntryInput) => apiClient.post<JournalEntryDetail>(`${base}/journal`, input),
  updateEntry: (id: string, input: JournalEntryInput) => apiClient.patch<JournalEntryDetail>(`${base}/journal/${id}`, input),
  deleteEntry: (id: string) => apiClient.delete<void>(`${base}/journal/${id}`),
  postEntry: (id: string) => apiClient.post<JournalEntryDetail>(`${base}/journal/${id}/post`),
  reverseEntry: (id: string, input: { date?: string; memo?: string }) => apiClient.post<JournalEntryDetail>(`${base}/journal/${id}/reverse`, input),
  correctEntry: (id: string, input: { date?: string }) => apiClient.post<{ reversalId: string; draftId: string }>(`${base}/journal/${id}/correct`, input),

  // Periods & depreciation
  periods: () => apiClient.get<Period[]>(`${base}/periods`),
  period: (id: string) => apiClient.get<Period>(`${base}/periods/${id}`),
  closePeriod: (id: string) => apiClient.post<Period>(`${base}/periods/${id}/close`),
  reviewPeriod: (id: string, notes?: string) => apiClient.post<Period>(`${base}/periods/${id}/review`, { notes }),
  reopenPeriod: (id: string, reason: string) => apiClient.post<Period>(`${base}/periods/${id}/reopen`, { reason }),
  depreciation: (month?: string) => apiClient.get<DepreciationSchedule>(`${base}/depreciation`, { query: { month } }),
  runDepreciation: (month: string) => apiClient.post<JournalEntryDetail>(`${base}/depreciation/run`, { month }),

  // Payables
  vendors: () => apiClient.get<Array<{ id: string; name: string; paymentTerms: string; status: string }>>(`${base}/vendors`),
  bills: (query: Query = {}) => apiClient.get<BillSummary[]>(`${base}/bills`, { query }),
  bill: (id: string) => apiClient.get<BillDetail>(`${base}/bills/${id}`),
  createBill: (input: BillFormInput) => apiClient.post<BillDetail>(`${base}/bills`, input),
  updateBill: (id: string, input: BillFormInput) => apiClient.put<BillDetail>(`${base}/bills/${id}`, input),
  deleteBill: (id: string) => apiClient.delete<void>(`${base}/bills/${id}`),
  approveBill: (id: string) => apiClient.post<BillDetail>(`${base}/bills/${id}/approve`),
  payBill: (id: string, input: PaymentFormInput) => apiClient.post<BillDetail>(`${base}/bills/${id}/payments`, input),
  voidBill: (id: string, reason: string) => apiClient.post<BillDetail>(`${base}/bills/${id}/void`, { reason }),
  payablesAging: (asOf?: string) => apiClient.get<AgingReport>(`${base}/bills/aging`, { query: { asOf } }),

  // Receivables
  customers: () => apiClient.get<Customer[]>(`${base}/customers`),
  createCustomer: (input: Record<string, unknown>) => apiClient.post<Customer>(`${base}/customers`, input),
  invoices: (query: Query = {}) => apiClient.get<InvoiceSummary[]>(`${base}/invoices`, { query }),
  invoice: (id: string) => apiClient.get<InvoiceDetail>(`${base}/invoices/${id}`),
  createInvoice: (input: InvoiceFormInput) => apiClient.post<InvoiceDetail>(`${base}/invoices`, input),
  issueInvoice: (id: string) => apiClient.post<InvoiceDetail>(`${base}/invoices/${id}/issue`),
  receivePayment: (id: string, input: PaymentFormInput) => apiClient.post<InvoiceDetail>(`${base}/invoices/${id}/payments`, input),
  voidInvoice: (id: string, reason: string) => apiClient.post<InvoiceDetail>(`${base}/invoices/${id}/void`, { reason }),
  receivablesAging: (asOf?: string) => apiClient.get<AgingReport>(`${base}/invoices/aging`, { query: { asOf } }),

  // Reports
  incomeStatement: (query: Query) => apiClient.get<IncomeStatement>(`${base}/reports/income-statement`, { query }),
  balanceSheet: (asOf: string) => apiClient.get<BalanceSheet>(`${base}/reports/balance-sheet`, { query: { asOf } }),
  cashFlow: (query: Query) => apiClient.get<CashFlowStatement>(`${base}/reports/cash-flow`, { query }),
  trialBalance: (asOf: string) => apiClient.get<TrialBalance>(`${base}/reports/trial-balance`, { query: { asOf } }),
  generalLedger: (query: Query) => apiClient.get<GeneralLedger>(`${base}/reports/general-ledger`, { query }),
  expenseReport: (query: Query) => apiClient.get<ExpenseReport>(`${base}/reports/expenses`, { query }),
  budgetVsActual: (query: Query) => apiClient.get<BudgetVsActual>(`${base}/reports/budget-vs-actual`, { query }),
  /** Direct download URL for a report as CSV. */
  exportUrl: (report: string, query: Query) => buildUrl(`${base}/reports/${report}`, { ...query, format: 'csv' }),

  // Budgets
  budgets: () => apiClient.get<BudgetSummary[]>(`${base}/budgets`),
  budget: (id: string) => apiClient.get<BudgetGrid>(`${base}/budgets/${id}`),
  createBudget: (input: { name: string; fiscalYear: number; basis: 'blank' | 'prior-year'; growthBps: number }) => apiClient.post<BudgetGrid>(`${base}/budgets`, input),
  updateBudgetLines: (id: string, cells: Array<{ accountId: string; month: string; amountCents: number }>) => apiClient.put<BudgetGrid>(`${base}/budgets/${id}/lines`, { cells }),
  setBudgetStatus: (id: string, status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED') => apiClient.post<BudgetGrid>(`${base}/budgets/${id}/status`, { status }),

  // Banking
  bankAccounts: () => apiClient.get<BankAccount[]>(`${base}/bank-accounts`),
  bankTransactions: (accountId: string, query: Query = {}) => apiClient.get<BankTransaction[]>(`${base}/bank-accounts/${accountId}/transactions`, { query }),
  uncleared: (accountId: string, to?: string) => apiClient.get<BookLine[]>(`${base}/bank-accounts/${accountId}/uncleared`, { query: { to } }),
  importStatement: (accountId: string, csv: string) => apiClient.post<{ batch: string; created: number; duplicates: number; autoMatched: number }>(`${base}/bank-accounts/${accountId}/import`, { csv }),
  autoMatch: (accountId: string) => apiClient.post<{ matched: number }>(`${base}/bank-accounts/${accountId}/auto-match`),
  suggestions: (txnId: string) => apiClient.get<BookLine[]>(`${base}/bank-transactions/${txnId}/suggestions`),
  match: (txnId: string, lineId: string) => apiClient.post(`${base}/bank-transactions/${txnId}/match`, { lineId }),
  unmatch: (txnId: string) => apiClient.post(`${base}/bank-transactions/${txnId}/unmatch`),
  ignore: (txnId: string, ignore: boolean) => apiClient.post(`${base}/bank-transactions/${txnId}/ignore`, { ignore }),
  bookBankItem: (txnId: string, accountId: string, memo?: string) => apiClient.post<JournalEntryDetail>(`${base}/bank-transactions/${txnId}/book`, { accountId, memo }),
  reconciliations: () => apiClient.get<ReconciliationListItem[]>(`${base}/reconciliations`),
  reconciliation: (id: string) => apiClient.get<ReconciliationSummary>(`${base}/reconciliations/${id}`),
  startReconciliation: (input: { cashAccountId: string; statementDate: string; statementBalanceCents: number }) => apiClient.post<ReconciliationSummary>(`${base}/reconciliations`, input),
  completeReconciliation: (id: string) => apiClient.post<ReconciliationSummary>(`${base}/reconciliations/${id}/complete`),
};
