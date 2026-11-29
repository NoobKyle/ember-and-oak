import type { Request, RequestHandler } from 'express';
import * as accounts from '../services/accounting/accounts';
import * as banking from '../services/accounting/banking';
import * as budgets from '../services/accounting/budgets';
import { getAccountingContext } from '../services/accounting/context';
import * as depreciation from '../services/accounting/depreciation';
import * as journal from '../services/accounting/journal';
import { financeOverview } from '../services/accounting/overview';
import * as payables from '../services/accounting/payables';
import * as periods from '../services/accounting/periods';
import * as posting from '../services/accounting/posting';
import * as receivables from '../services/accounting/receivables';
import * as statements from '../services/accounting/statements';
import { sendCsv, toCsv } from '../utils/csv';
import { monthOf } from '../utils/dates';
import { sendSuccess } from '../utils/response';

// Query strings are validated and coerced by the route's Zod schema before reaching here.
type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as Q;
const id = (req: Request) => String(req.params.id);
const wantsCsv = (req: Request) => q(req).format === 'csv';

// ── Overview ──────────────────────────────────────────────────────────────

export const overview: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await financeOverview(ctx, q(req).year));
};

// ── Chart of accounts ─────────────────────────────────────────────────────

export const listAccounts: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await accounts.listAccounts(ctx.companyId, ctx.businessDate, q(req)));
};
export const getAccount: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await accounts.getAccount(ctx.companyId, id(req), ctx.businessDate));
};
export const createAccount: RequestHandler = async (req, res) => {
  sendSuccess(res, await accounts.createAccount(await getAccountingContext(), req.body), 201);
};
export const updateAccount: RequestHandler = async (req, res) => {
  sendSuccess(res, await accounts.updateAccount(await getAccountingContext(), id(req), req.body));
};
export const deactivateAccount: RequestHandler = async (req, res) => {
  sendSuccess(res, await accounts.setAccountActive(await getAccountingContext(), id(req), false));
};
export const activateAccount: RequestHandler = async (req, res) => {
  sendSuccess(res, await accounts.setAccountActive(await getAccountingContext(), id(req), true));
};

// ── Journal ───────────────────────────────────────────────────────────────

export const listEntries: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const result = await journal.listEntries(ctx.companyId, q(req) as journal.JournalListQuery);
  sendSuccess(res, result.items, 200, { total: result.total, page: result.page, pageSize: result.pageSize });
};
export const getEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await journal.getEntry(ctx.companyId, id(req)));
};
export const createEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const entry = await posting.createDraft(ctx, req.body);
  sendSuccess(res, await journal.getEntry(ctx.companyId, entry.id), 201);
};
export const updateEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await posting.updateDraft(ctx, id(req), req.body);
  sendSuccess(res, await journal.getEntry(ctx.companyId, id(req)));
};
export const deleteEntry: RequestHandler = async (req, res) => {
  await posting.deleteDraft(await getAccountingContext(), id(req));
  res.status(204).end();
};
export const postEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await posting.postDraft(ctx, id(req));
  sendSuccess(res, await journal.getEntry(ctx.companyId, id(req)));
};
export const reverseEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const reversal = await posting.reverse(ctx, id(req), req.body);
  sendSuccess(res, await journal.getEntry(ctx.companyId, reversal.id), 201);
};
export const correctEntry: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { reversal, draft } = await posting.correct(ctx, id(req), req.body);
  sendSuccess(res, { reversalId: reversal.id, draftId: draft.id }, 201);
};

// ── Periods & depreciation ────────────────────────────────────────────────

export const listPeriods: RequestHandler = async (_req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await periods.listPeriods(ctx.companyId));
};
export const getPeriod: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await periods.getPeriod(ctx.companyId, id(req)));
};
export const closePeriod: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await periods.closePeriod(ctx, id(req));
  sendSuccess(res, await periods.getPeriod(ctx.companyId, id(req)));
};
export const reviewPeriod: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await periods.reviewPeriod(ctx, id(req), req.body.notes);
  sendSuccess(res, await periods.getPeriod(ctx.companyId, id(req)));
};
export const reopenPeriod: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await periods.reopenPeriod(ctx, id(req), req.body.reason);
  sendSuccess(res, await periods.getPeriod(ctx.companyId, id(req)));
};
export const depreciationSchedule: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await depreciation.depreciationSchedule(ctx.companyId, q(req).month ?? monthOf(ctx.businessDate)));
};
export const runDepreciation: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const entry = await depreciation.runDepreciation(ctx, req.body.month);
  sendSuccess(res, await journal.getEntry(ctx.companyId, entry.id), 201);
};

// ── Payables ──────────────────────────────────────────────────────────────

export const listVendors: RequestHandler = async (_req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await payables.listVendorOptions(ctx.companyId));
};

export const listBills: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await payables.listBills(ctx.companyId, ctx.businessDate, q(req)));
};
export const getBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await payables.getBill(ctx.companyId, id(req), ctx.businessDate));
};
export const createBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const bill = await payables.createBill(ctx, req.body);
  sendSuccess(res, await payables.getBill(ctx.companyId, bill.id, ctx.businessDate), 201);
};
export const updateBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payables.updateBill(ctx, id(req), req.body);
  sendSuccess(res, await payables.getBill(ctx.companyId, id(req), ctx.businessDate));
};
export const deleteBill: RequestHandler = async (req, res) => {
  await payables.deleteBill(await getAccountingContext(), id(req));
  res.status(204).end();
};
export const approveBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payables.approveBill(ctx, id(req));
  sendSuccess(res, await payables.getBill(ctx.companyId, id(req), ctx.businessDate));
};
export const payBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { accountId, ...rest } = req.body;
  await payables.payBill(ctx, id(req), { ...rest, fromAccountId: accountId });
  sendSuccess(res, await payables.getBill(ctx.companyId, id(req), ctx.businessDate), 201);
};
export const voidBill: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payables.voidBill(ctx, id(req), req.body);
  sendSuccess(res, await payables.getBill(ctx.companyId, id(req), ctx.businessDate));
};
export const payablesAging: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const aging = await payables.payablesAging(ctx.companyId, q(req).asOf ?? ctx.businessDate);
  if (wantsCsv(req)) return sendCsv(res, `ap-aging-${aging.asOf}.csv`, agingCsv(aging, 'Vendor'));
  sendSuccess(res, aging);
};

// ── Receivables ───────────────────────────────────────────────────────────

export const listCustomers: RequestHandler = async (_req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await receivables.listCustomers(ctx.companyId, ctx.businessDate));
};
export const createCustomer: RequestHandler = async (req, res) => {
  sendSuccess(res, await receivables.createCustomer(await getAccountingContext(), req.body), 201);
};
export const updateCustomer: RequestHandler = async (req, res) => {
  sendSuccess(res, await receivables.updateCustomer(await getAccountingContext(), id(req), req.body));
};
export const listInvoices: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await receivables.listInvoices(ctx.companyId, ctx.businessDate, q(req)));
};
export const getInvoice: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await receivables.getInvoice(ctx.companyId, id(req), ctx.businessDate));
};
export const createInvoice: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const inv = await receivables.createInvoice(ctx, req.body);
  sendSuccess(res, await receivables.getInvoice(ctx.companyId, inv.id, ctx.businessDate), 201);
};
export const issueInvoice: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await receivables.issueInvoice(ctx, id(req));
  sendSuccess(res, await receivables.getInvoice(ctx.companyId, id(req), ctx.businessDate));
};
export const receivePayment: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { accountId, ...rest } = req.body;
  await receivables.receivePayment(ctx, id(req), { ...rest, toAccountId: accountId });
  sendSuccess(res, await receivables.getInvoice(ctx.companyId, id(req), ctx.businessDate), 201);
};
export const voidInvoice: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await receivables.voidInvoice(ctx, id(req), req.body);
  sendSuccess(res, await receivables.getInvoice(ctx.companyId, id(req), ctx.businessDate));
};
export const receivablesAging: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const aging = await receivables.receivablesAging(ctx.companyId, q(req).asOf ?? ctx.businessDate);
  if (wantsCsv(req)) return sendCsv(res, `ar-aging-${aging.asOf}.csv`, agingCsv(aging, 'Customer'));
  sendSuccess(res, aging);
};

interface AgingReport {
  buckets: Array<{ key: payables.AgingKey; label: string }>;
  rows: Array<{ name: string; buckets: Record<payables.AgingKey, number>; totalCents: number }>;
}

function agingCsv(aging: AgingReport, label: string) {
  type Row = AgingReport['rows'][number];
  return toCsv<Row>(
    [
      { header: label, value: (r) => r.name },
      ...aging.buckets.map((b) => ({ header: b.label, money: true, value: (r: Row) => r.buckets[b.key] })),
      { header: 'Total', money: true, value: (r) => r.totalCents },
    ],
    aging.rows,
  );
}

// ── Reports ───────────────────────────────────────────────────────────────

export const incomeStatement: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { from, to, columns, compare } = q(req);
  const report = await statements.incomeStatement(ctx.companyId, { from, to }, { columns, compare });
  if (!wantsCsv(req)) return sendSuccess(res, report);
  const rows: Array<{ label: string; amounts: number[] }> = [];
  for (const s of report.sections) {
    if (!s.rows.length) continue;
    rows.push({ label: s.label.toUpperCase(), amounts: [] });
    for (const r of s.rows) rows.push({ label: `${r.code} ${r.name}`, amounts: r.amounts });
    rows.push({ label: `Total ${s.label.toLowerCase()}`, amounts: s.totals });
    if (s.key === 'cogs') rows.push({ label: 'GROSS PROFIT', amounts: report.grossProfit });
    if (s.key === 'operating') rows.push({ label: 'OPERATING INCOME', amounts: report.operatingIncome });
  }
  rows.push({ label: 'NET INCOME', amounts: report.netIncome });
  sendCsv(res, `income-statement-${from}-to-${to}.csv`, toCsv(
    [{ header: 'Line', value: (r) => r.label }, ...report.columns.map((c, i) => ({ header: c.label, money: true, value: (r: (typeof rows)[number]) => r.amounts[i] }))],
    rows,
  ));
};

export const balanceSheet: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const asOf = q(req).asOf ?? ctx.businessDate;
  const report = await statements.balanceSheet(ctx.companyId, asOf);
  if (!wantsCsv(req)) return sendSuccess(res, report);
  const rows = [
    ...report.assets.current.map((l) => ({ section: 'Current assets', ...l })),
    ...report.assets.longTerm.map((l) => ({ section: 'Long-term assets', ...l })),
    { section: 'TOTAL ASSETS', code: '', name: '', category: null, amountCents: report.assets.total },
    ...report.liabilities.current.map((l) => ({ section: 'Current liabilities', ...l })),
    ...report.liabilities.longTerm.map((l) => ({ section: 'Long-term liabilities', ...l })),
    { section: 'TOTAL LIABILITIES', code: '', name: '', category: null, amountCents: report.liabilities.total },
    ...report.equity.lines.map((l) => ({ section: 'Equity', ...l })),
    { section: 'TOTAL EQUITY', code: '', name: '', category: null, amountCents: report.equity.total },
    { section: 'TOTAL LIABILITIES AND EQUITY', code: '', name: '', category: null, amountCents: report.totalLiabilitiesAndEquity },
  ];
  sendCsv(res, `balance-sheet-${asOf}.csv`, toCsv(
    [{ header: 'Section', value: (r) => r.section }, { header: 'Account', value: (r) => r.code }, { header: 'Name', value: (r) => r.name }, { header: 'Amount', money: true, value: (r) => r.amountCents }],
    rows,
  ));
};

export const cashFlow: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { from, to } = q(req);
  const report = await statements.cashFlowStatement(ctx.companyId, { from, to });
  if (!wantsCsv(req)) return sendSuccess(res, report);
  const rows = [
    { section: 'Beginning cash', label: '', amountCents: report.beginningCashCents },
    ...report.sections.flatMap((s) => [...s.items.map((i) => ({ section: s.label, ...i })), { section: s.label, label: 'Net cash', amountCents: s.totalCents }]),
    { section: 'Net change in cash', label: '', amountCents: report.netChangeCents },
    { section: 'Ending cash', label: '', amountCents: report.endingCashCents },
  ];
  sendCsv(res, `cash-flow-${from}-to-${to}.csv`, toCsv(
    [{ header: 'Section', value: (r) => r.section }, { header: 'Line', value: (r) => r.label }, { header: 'Amount', money: true, value: (r) => r.amountCents }],
    rows,
  ));
};

export const trialBalance: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const asOf = q(req).asOf ?? ctx.businessDate;
  const report = await statements.trialBalance(ctx.companyId, asOf);
  if (!wantsCsv(req)) return sendSuccess(res, report);
  sendCsv(res, `trial-balance-${asOf}.csv`, toCsv(
    [{ header: 'Account', value: (r) => r.code }, { header: 'Name', value: (r) => r.name }, { header: 'Debit', money: true, value: (r) => r.debitCents || null }, { header: 'Credit', money: true, value: (r) => r.creditCents || null }],
    [...report.rows, { code: '', name: 'TOTAL', type: '', debitCents: report.totalDebits, creditCents: report.totalCredits }],
  ));
};

export const generalLedger: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { from, to, accountId } = q(req);
  const report = await statements.generalLedger(ctx.companyId, { from, to }, accountId);
  if (!wantsCsv(req)) return sendSuccess(res, report);
  const rows = report.accounts.flatMap((a) => [
    { account: `${a.code} ${a.name}`, date: from, number: '', memo: 'Opening balance', reference: '', debit: null as number | null, credit: null as number | null, balance: a.openingCents },
    ...a.lines.map((l) => ({ account: `${a.code} ${a.name}`, date: l.date, number: l.number, memo: l.memo, reference: l.reference ?? '', debit: l.debitCents || null, credit: l.creditCents || null, balance: l.balanceCents })),
  ]);
  sendCsv(res, `general-ledger-${from}-to-${to}.csv`, toCsv(
    [
      { header: 'Account', value: (r) => r.account }, { header: 'Date', value: (r) => r.date }, { header: 'Entry', value: (r) => r.number },
      { header: 'Memo', value: (r) => r.memo }, { header: 'Reference', value: (r) => r.reference },
      { header: 'Debit', money: true, value: (r) => r.debit }, { header: 'Credit', money: true, value: (r) => r.credit }, { header: 'Balance (debit +)', money: true, value: (r) => r.balance },
    ],
    rows,
  ));
};

export const expenseReport: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { from, to } = q(req);
  const report = await statements.expenseReport(ctx.companyId, { from, to });
  if (!wantsCsv(req)) return sendSuccess(res, report);
  sendCsv(res, `expenses-${from}-to-${to}.csv`, toCsv(
    [{ header: 'Account', value: (r) => r.code }, { header: 'Name', value: (r) => r.name }, { header: 'Category', value: (r) => r.category }, { header: 'Amount', money: true, value: (r) => r.amountCents }],
    report.accounts,
  ));
};

export const budgetVsActual: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const { budgetId, fromMonth, toMonth } = q(req);
  const report = await budgets.budgetVsActual(ctx.companyId, budgetId, { fromMonth, toMonth });
  if (!wantsCsv(req)) return sendSuccess(res, report);
  sendCsv(res, `budget-vs-actual-${fromMonth}-to-${toMonth}.csv`, toCsv(
    [
      { header: 'Account', value: (r) => r.code }, { header: 'Name', value: (r) => r.name }, { header: 'Type', value: (r) => r.type },
      { header: 'Budget', money: true, value: (r) => r.budgetCents }, { header: 'Actual', money: true, value: (r) => r.actualCents },
      { header: 'Variance', money: true, value: (r) => r.varianceCents }, { header: 'Favorable', value: (r) => (r.favorable ? 'yes' : 'no') },
    ],
    [...report.revenue, ...report.expenses],
  ));
};

// ── Budgets ───────────────────────────────────────────────────────────────

export const listBudgets: RequestHandler = async (_req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await budgets.listBudgets(ctx.companyId));
};
export const getBudget: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await budgets.getBudget(ctx.companyId, id(req)));
};
export const createBudget: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const b = await budgets.createBudget(ctx, req.body);
  sendSuccess(res, await budgets.getBudget(ctx.companyId, b.id), 201);
};
export const updateBudgetLines: RequestHandler = async (req, res) => {
  sendSuccess(res, await budgets.updateBudgetLines(await getAccountingContext(), id(req), req.body.cells));
};
export const setBudgetStatus: RequestHandler = async (req, res) => {
  sendSuccess(res, await budgets.setBudgetStatus(await getAccountingContext(), id(req), req.body.status));
};

// ── Banking ───────────────────────────────────────────────────────────────

export const bankAccounts: RequestHandler = async (_req, res) => {
  sendSuccess(res, await banking.listBankAccounts(await getAccountingContext()));
};
export const bankTransactions: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await banking.listBankTransactions(ctx.companyId, id(req), q(req)));
};
export const unclearedLines: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await banking.unclearedBookLines(ctx.companyId, id(req), q(req).to ?? ctx.businessDate));
};
export const importStatement: RequestHandler = async (req, res) => {
  sendSuccess(res, await banking.importStatement(await getAccountingContext(), id(req), req.body.csv), 201);
};
export const autoMatch: RequestHandler = async (req, res) => {
  sendSuccess(res, { matched: await banking.autoMatch(await getAccountingContext(), id(req)) });
};
export const matchSuggestions: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await banking.matchSuggestions(ctx.companyId, id(req)));
};
export const matchTxn: RequestHandler = async (req, res) => {
  sendSuccess(res, await banking.matchTransaction(await getAccountingContext(), id(req), req.body.lineId));
};
export const unmatchTxn: RequestHandler = async (req, res) => {
  sendSuccess(res, await banking.unmatchTransaction(await getAccountingContext(), id(req)));
};
export const ignoreTxn: RequestHandler = async (req, res) => {
  sendSuccess(res, await banking.ignoreTransaction(await getAccountingContext(), id(req), req.body.ignore));
};
export const bookTxn: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const entry = await banking.createEntryFromBank(ctx, id(req), req.body);
  sendSuccess(res, await journal.getEntry(ctx.companyId, entry.id), 201);
};
export const listReconciliations: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await banking.listReconciliations(ctx.companyId, q(req).accountId));
};
export const startReconciliation: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const r = await banking.startReconciliation(ctx, req.body);
  sendSuccess(res, await banking.reconciliationSummary(ctx.companyId, r.id), 201);
};
export const reconciliationSummary: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await banking.reconciliationSummary(ctx.companyId, id(req)));
};
export const completeReconciliation: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await banking.completeReconciliation(ctx, id(req));
  sendSuccess(res, await banking.reconciliationSummary(ctx.companyId, id(req)));
};

