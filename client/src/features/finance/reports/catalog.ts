/** Report catalog shared by the Reports landing page and the statements viewer. */
export const REPORTS = [
  { key: 'income-statement', label: 'Income statement', description: 'Revenue, expenses and net income for a period' },
  { key: 'balance-sheet', label: 'Balance sheet', description: 'Assets, liabilities and equity at a date' },
  { key: 'cash-flow', label: 'Cash flow statement', description: 'Operating, investing and financing cash' },
  { key: 'trial-balance', label: 'Trial balance', description: 'Every account’s debit or credit balance' },
  { key: 'general-ledger', label: 'General ledger', description: 'Line-by-line activity with running balances' },
  { key: 'expenses', label: 'Expense report', description: 'Spending by account, category and vendor' },
  { key: 'budget-vs-actual', label: 'Budget vs. actual', description: 'Targets and limits against results' },
] as const;
