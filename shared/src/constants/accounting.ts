/**
 * Reporting groups over the chart of accounts. Codes are matched by prefix
 * range so new accounts inside a range are picked up automatically.
 */
export const EXPENSE_GROUPS = [
  { key: 'cogs', label: 'Cost of goods', from: '5000', to: '5999' },
  { key: 'payroll', label: 'Payroll', from: '6000', to: '6099' },
  { key: 'occupancy', label: 'Occupancy & utilities', from: '6100', to: '6299' },
  { key: 'operating', label: 'Operating', from: '6300', to: '6899' },
  { key: 'depreciation', label: 'Depreciation', from: '6900', to: '6999' },
  { key: 'interest', label: 'Interest', from: '7000', to: '7999' },
] as const;
export type ExpenseGroupKey = (typeof EXPENSE_GROUPS)[number]['key'];

/** Expense groups that make up operating expenses (everything except interest). */
export const OPERATING_EXPENSE_GROUPS: readonly ExpenseGroupKey[] = ['cogs', 'payroll', 'occupancy', 'operating', 'depreciation'];

export function expenseGroupOf(code: string): ExpenseGroupKey | null {
  const group = EXPENSE_GROUPS.find((g) => code >= g.from && code <= g.to);
  return group ? group.key : null;
}

export const ACCOUNT_CODES = {
  cash: '1000',
  accountsReceivable: '1100',
  accountsPayable: '2000',
} as const;
