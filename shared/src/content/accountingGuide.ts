/**
 * Short, plain-language explanations shown next to the figures they describe.
 * Educational context only. This is not accounting, legal or tax advice.
 */
export const ACCOUNTING_GUIDE = {
  debitsCredits: {
    title: 'Debits and credits',
    body:
      'Every transaction is recorded twice: once as a debit and once as a credit, for the same total. Debits increase assets and expenses; credits increase liabilities, equity and revenue. ' +
      'Buying $85 of pitchers with cash is a $85 debit to Smallwares (expense up) and a $85 credit to Checking (cash down). If the two sides do not match, the entry cannot be posted.',
  },
  assetsLiabilities: {
    title: 'Assets and liabilities',
    body:
      'Assets are what the business owns or is owed: cash, inventory, equipment, money customers owe. Liabilities are what it owes others: unpaid vendor bills, sales tax collected for the state, loans. ' +
      'The balance sheet always satisfies Assets = Liabilities + Owner equity.',
  },
  revenueExpenses: {
    title: 'Revenue and expenses',
    body:
      'Revenue is what the cafe earns from selling coffee, food and catering. Expenses are the costs of earning it: ingredients, wages, rent. ' +
      'Ember & Oak uses accrual accounting, so both are recorded when they are earned or incurred, not when cash changes hands.',
  },
  cashVsProfit: {
    title: 'Cash flow vs. profit',
    body:
      'Profit (net income) is revenue minus expenses. Cash flow is money actually moving in and out of the bank. They differ because of timing and non-cash items: ' +
      'depreciation reduces profit but not cash, loan principal reduces cash but is not an expense, and a catering invoice is revenue before the customer pays.',
  },
  accountsPayable: {
    title: 'Accounts payable',
    body:
      'Bills received from vendors but not yet paid. Approving a bill records the expense and increases payables; paying it reduces cash and payables. ' +
      'Paying on time protects vendor terms; the aging report shows what is overdue.',
  },
  accountsReceivable: {
    title: 'Accounts receivable',
    body:
      'Money customers owe for work already invoiced, here the office catering accounts on 30-day terms. Revenue is recognized when the invoice is issued; ' +
      'collecting the payment turns the receivable into cash without changing revenue.',
  },
  depreciation: {
    title: 'Depreciation',
    body:
      'Equipment is recorded as an asset when bought, then its cost is spread over its useful life as a monthly expense. ' +
      'An $17,400 espresso machine with a $1,500 salvage value over 84 months costs about $189 a month. Depreciation is a non-cash expense.',
  },
  ownerEquity: {
    title: 'Owner equity',
    body:
      'The owner’s stake in the business: money contributed, plus profits kept in the business (retained earnings), minus distributions taken out. ' +
      'Distributions are not an expense. They reduce equity, not net income.',
  },
  doubleEntryIntegrity: {
    title: 'Why posted entries can’t be edited',
    body:
      'Once an entry is posted it becomes part of the permanent record. Mistakes are fixed with a reversal (an equal and opposite entry) and, if needed, a new corrected entry, so the audit trail always shows what happened.',
  },
  bankReconciliation: {
    title: 'Bank reconciliation',
    body:
      'Comparing the bank statement with the books line by line. Differences are usually timing (a check that has not cleared yet) or items the bank recorded that the books have not (fees, chargebacks). ' +
      'When statement balance ± outstanding items equals the book balance, the account is reconciled.',
  },
  budgets: {
    title: 'Budget vs. actual',
    body:
      'Revenue lines in the budget are targets and expense lines are limits. A favorable variance means more revenue or less spending than planned.',
  },
} as const;

export type GuideTopic = keyof typeof ACCOUNTING_GUIDE;

export const PAYROLL_TAX_DISCLAIMER =
  'Payroll tax amounts in this application are simplified illustrations for a fictional company. They are not tax advice. Consult a qualified payroll provider or CPA for actual obligations.';
