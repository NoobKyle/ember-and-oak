import {
  accountListQuerySchema,
  accountSchema,
  accountUpdateSchema,
  asOfQuerySchema,
  bankCreateEntrySchema,
  bankIgnoreSchema,
  bankImportSchema,
  bankMatchSchema,
  bankTxnQuerySchema,
  billListQuerySchema,
  billSchema,
  budgetCreateSchema,
  budgetLinesSchema,
  budgetStatusSchema,
  budgetVsActualQuerySchema,
  customerSchema,
  dateRangeQuerySchema,
  depreciationRunSchema,
  generalLedgerQuerySchema,
  idParamSchema,
  incomeStatementQuerySchema,
  invoiceListQuerySchema,
  invoiceSchema,
  journalEntrySchema,
  journalListQuerySchema,
  monthQuerySchema,
  paymentSchema,
  reconciliationStartSchema,
  reopenPeriodSchema,
  reverseEntrySchema,
  reviewPeriodSchema,
  voidSchema,
  yearQuerySchema,
} from '@ember/shared';
import { Router } from 'express';
import * as c from '../controllers/finance.controller';
import { validate } from '../middleware/validate';

const byId = { params: idParamSchema };

/** /api/finance — the accounting module. */
export const financeRouter = Router();

financeRouter.get('/overview', validate({ query: yearQuerySchema }), c.overview);

// Chart of accounts
financeRouter.get('/accounts', validate({ query: accountListQuerySchema }), c.listAccounts);
financeRouter.post('/accounts', validate({ body: accountSchema }), c.createAccount);
financeRouter.get('/accounts/:id', validate(byId), c.getAccount);
financeRouter.patch('/accounts/:id', validate({ ...byId, body: accountUpdateSchema }), c.updateAccount);
financeRouter.post('/accounts/:id/deactivate', validate(byId), c.deactivateAccount);
financeRouter.post('/accounts/:id/activate', validate(byId), c.activateAccount);

// Journal
financeRouter.get('/journal', validate({ query: journalListQuerySchema }), c.listEntries);
financeRouter.post('/journal', validate({ body: journalEntrySchema }), c.createEntry);
financeRouter.get('/journal/:id', validate(byId), c.getEntry);
financeRouter.patch('/journal/:id', validate({ ...byId, body: journalEntrySchema }), c.updateEntry);
financeRouter.delete('/journal/:id', validate(byId), c.deleteEntry);
financeRouter.post('/journal/:id/post', validate(byId), c.postEntry);
financeRouter.post('/journal/:id/reverse', validate({ ...byId, body: reverseEntrySchema }), c.reverseEntry);
financeRouter.post('/journal/:id/correct', validate({ ...byId, body: reverseEntrySchema }), c.correctEntry);

// Periods & depreciation
financeRouter.get('/periods', c.listPeriods);
financeRouter.get('/periods/:id', validate(byId), c.getPeriod);
financeRouter.post('/periods/:id/close', validate(byId), c.closePeriod);
financeRouter.post('/periods/:id/review', validate({ ...byId, body: reviewPeriodSchema }), c.reviewPeriod);
financeRouter.post('/periods/:id/reopen', validate({ ...byId, body: reopenPeriodSchema }), c.reopenPeriod);
financeRouter.get('/depreciation', validate({ query: monthQuerySchema }), c.depreciationSchedule);
financeRouter.post('/depreciation/run', validate({ body: depreciationRunSchema }), c.runDepreciation);

// Payables
financeRouter.get('/vendors', c.listVendors);
financeRouter.get('/bills', validate({ query: billListQuerySchema }), c.listBills);
financeRouter.post('/bills', validate({ body: billSchema }), c.createBill);
financeRouter.get('/bills/aging', validate({ query: asOfQuerySchema }), c.payablesAging);
financeRouter.get('/bills/:id', validate(byId), c.getBill);
financeRouter.put('/bills/:id', validate({ ...byId, body: billSchema }), c.updateBill);
financeRouter.delete('/bills/:id', validate(byId), c.deleteBill);
financeRouter.post('/bills/:id/approve', validate(byId), c.approveBill);
financeRouter.post('/bills/:id/payments', validate({ ...byId, body: paymentSchema }), c.payBill);
financeRouter.post('/bills/:id/void', validate({ ...byId, body: voidSchema }), c.voidBill);

// Receivables
financeRouter.get('/customers', c.listCustomers);
financeRouter.post('/customers', validate({ body: customerSchema }), c.createCustomer);
financeRouter.patch('/customers/:id', validate({ ...byId, body: customerSchema.partial() }), c.updateCustomer);
financeRouter.get('/invoices', validate({ query: invoiceListQuerySchema }), c.listInvoices);
financeRouter.post('/invoices', validate({ body: invoiceSchema }), c.createInvoice);
financeRouter.get('/invoices/aging', validate({ query: asOfQuerySchema }), c.receivablesAging);
financeRouter.get('/invoices/:id', validate(byId), c.getInvoice);
financeRouter.post('/invoices/:id/issue', validate(byId), c.issueInvoice);
financeRouter.post('/invoices/:id/payments', validate({ ...byId, body: paymentSchema }), c.receivePayment);
financeRouter.post('/invoices/:id/void', validate({ ...byId, body: voidSchema }), c.voidInvoice);

// Reports (all accept ?format=csv)
financeRouter.get('/reports/income-statement', validate({ query: incomeStatementQuerySchema }), c.incomeStatement);
financeRouter.get('/reports/balance-sheet', validate({ query: asOfQuerySchema }), c.balanceSheet);
financeRouter.get('/reports/cash-flow', validate({ query: dateRangeQuerySchema }), c.cashFlow);
financeRouter.get('/reports/trial-balance', validate({ query: asOfQuerySchema }), c.trialBalance);
financeRouter.get('/reports/general-ledger', validate({ query: generalLedgerQuerySchema }), c.generalLedger);
financeRouter.get('/reports/expenses', validate({ query: dateRangeQuerySchema }), c.expenseReport);
financeRouter.get('/reports/budget-vs-actual', validate({ query: budgetVsActualQuerySchema }), c.budgetVsActual);

// Budgets
financeRouter.get('/budgets', c.listBudgets);
financeRouter.post('/budgets', validate({ body: budgetCreateSchema }), c.createBudget);
financeRouter.get('/budgets/:id', validate(byId), c.getBudget);
financeRouter.put('/budgets/:id/lines', validate({ ...byId, body: budgetLinesSchema }), c.updateBudgetLines);
financeRouter.post('/budgets/:id/status', validate({ ...byId, body: budgetStatusSchema }), c.setBudgetStatus);

// Banking
financeRouter.get('/bank-accounts', c.bankAccounts);
financeRouter.get('/bank-accounts/:id/transactions', validate({ ...byId, query: bankTxnQuerySchema }), c.bankTransactions);
financeRouter.get('/bank-accounts/:id/uncleared', validate(byId), c.unclearedLines);
financeRouter.post('/bank-accounts/:id/import', validate({ ...byId, body: bankImportSchema }), c.importStatement);
financeRouter.post('/bank-accounts/:id/auto-match', validate(byId), c.autoMatch);
financeRouter.get('/bank-transactions/:id/suggestions', validate(byId), c.matchSuggestions);
financeRouter.post('/bank-transactions/:id/match', validate({ ...byId, body: bankMatchSchema }), c.matchTxn);
financeRouter.post('/bank-transactions/:id/unmatch', validate(byId), c.unmatchTxn);
financeRouter.post('/bank-transactions/:id/ignore', validate({ ...byId, body: bankIgnoreSchema }), c.ignoreTxn);
financeRouter.post('/bank-transactions/:id/book', validate({ ...byId, body: bankCreateEntrySchema }), c.bookTxn);
financeRouter.get('/reconciliations', c.listReconciliations);
financeRouter.post('/reconciliations', validate({ body: reconciliationStartSchema }), c.startReconciliation);
financeRouter.get('/reconciliations/:id', validate(byId), c.reconciliationSummary);
financeRouter.post('/reconciliations/:id/complete', validate(byId), c.completeReconciliation);
