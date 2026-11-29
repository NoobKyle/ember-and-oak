import { z } from 'zod';
import { BUDGET_STATUSES, LEDGER_ACCOUNT_TYPES, PAYMENT_METHODS } from '../constants/statuses';

/** Money crosses the API as whole cents. Floats are rejected outright. */
export const centsSchema = z.number().int('Amounts must be whole cents').refine(Number.isSafeInteger, 'Amount is too large');
export const positiveCents = centsSchema.refine((v) => v > 0, 'Amount must be greater than zero');
export const nonNegativeCents = centsSchema.refine((v) => v >= 0, 'Amount cannot be negative');

export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export const isoMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');
const optionalText = z.string().trim().max(500).nullish();

export const dateRangeQuerySchema = z
  .object({ from: isoDay, to: isoDay, format: z.enum(['json', 'csv']).default('json') })
  .refine((v) => v.from <= v.to, { message: 'Start date must be on or before end date', path: ['from'] });

export const asOfQuerySchema = z.object({ asOf: isoDay.optional(), format: z.enum(['json', 'csv']).default('json') });

export const incomeStatementQuerySchema = z
  .object({
    from: isoDay,
    to: isoDay,
    columns: z.enum(['total', 'month']).default('total'),
    compare: z.enum(['none', 'prior']).default('none'),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .refine((v) => v.from <= v.to, { message: 'Start date must be on or before end date', path: ['from'] });

export const generalLedgerQuerySchema = z
  .object({ from: isoDay, to: isoDay, accountId: z.string().optional(), format: z.enum(['json', 'csv']).default('json') })
  .refine((v) => v.from <= v.to, { message: 'Start date must be on or before end date', path: ['from'] });

export const budgetVsActualQuerySchema = z.object({
  budgetId: z.string().min(1),
  fromMonth: isoMonth,
  toMonth: isoMonth,
  format: z.enum(['json', 'csv']).default('json'),
});

// ── Journal ─────────────────────────────────────────────────────────────

export const journalLineSchema = z.object({
  accountId: z.string().min(1, 'Choose an account'),
  debitCents: nonNegativeCents.default(0),
  creditCents: nonNegativeCents.default(0),
  memo: optionalText,
  vendorId: z.string().nullish(),
  employeeId: z.string().nullish(),
});

export const journalEntrySchema = z.object({
  date: isoDay,
  memo: z.string().trim().min(1, 'Describe the entry').max(300),
  reference: z.string().trim().max(60).nullish(),
  lines: z.array(journalLineSchema).min(1, 'Add at least one line').max(100),
});
export type JournalEntryInput = z.infer<typeof journalEntrySchema>;

export const journalListQuerySchema = z.object({
  status: z.enum(['DRAFT', 'POSTED']).optional(),
  source: z.string().optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  accountId: z.string().optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const reverseEntrySchema = z.object({ date: isoDay.optional(), memo: z.string().trim().max(300).optional() });

// ── Chart of accounts ───────────────────────────────────────────────────

export const accountSchema = z.object({
  code: z.string().regex(/^\d{4}$/, 'Four-digit code'),
  name: z.string().trim().min(2).max(80),
  type: z.enum(LEDGER_ACCOUNT_TYPES),
  subtype: z.string().trim().max(40).nullish(),
  reportingCategory: z.string().trim().max(60).nullish(),
  parentCode: z.string().regex(/^\d{4}$/).nullish(),
  description: optionalText,
});
export type AccountFormInput = z.infer<typeof accountSchema>;
export const accountUpdateSchema = accountSchema.partial();
export const accountListQuerySchema = z.object({
  type: z.enum(LEDGER_ACCOUNT_TYPES).optional(),
  includeInactive: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

// ── Payables & receivables ──────────────────────────────────────────────

export const billLineSchema = z.object({
  accountId: z.string().min(1, 'Choose an account'),
  description: z.string().trim().min(1, 'Describe the line').max(200),
  amountCents: positiveCents,
});

export const billSchema = z
  .object({
    vendorId: z.string().min(1, 'Choose a vendor'),
    billNumber: z.string().trim().min(1, 'Vendor invoice number is required').max(40),
    issueDate: isoDay,
    dueDate: isoDay.nullish(),
    description: z.string().trim().min(1).max(200),
    memo: optionalText,
    lines: z.array(billLineSchema).min(1, 'Add at least one line').max(50),
  })
  .refine((v) => !v.dueDate || v.dueDate >= v.issueDate, { message: 'Due date cannot be before the invoice date', path: ['dueDate'] });
export type BillFormInput = z.infer<typeof billSchema>;

export const paymentSchema = z.object({
  date: isoDay,
  amountCents: positiveCents,
  method: z.enum(PAYMENT_METHODS).default('ACH'),
  reference: z.string().trim().max(60).nullish(),
  accountId: z.string().nullish(),
});
export type PaymentFormInput = z.infer<typeof paymentSchema>;

export const voidSchema = z.object({ date: isoDay.optional(), reason: z.string().trim().min(3, 'Give a reason').max(200) });

export const billListQuerySchema = z.object({
  status: z.enum(['DRAFT', 'OPEN', 'PARTIAL', 'PAID', 'VOID', 'UNPAID']).optional(),
  vendorId: z.string().optional(),
  overdue: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  q: z.string().trim().max(80).optional(),
});

export const invoiceLineSchema = z.object({
  accountId: z.string().min(1, 'Choose a revenue account'),
  description: z.string().trim().min(1).max(200),
  quantityMilli: z.number().int().positive().default(1000),
  unitPriceCents: positiveCents,
  taxable: z.boolean().default(true),
});

export const invoiceSchema = z.object({
  customerId: z.string().min(1, 'Choose a customer'),
  invoiceNumber: z.string().trim().max(40).nullish(),
  issueDate: isoDay,
  dueDate: isoDay.nullish(),
  description: z.string().trim().min(1).max(200),
  memo: optionalText,
  lines: z.array(invoiceLineSchema).min(1).max(50),
});
export type InvoiceFormInput = z.infer<typeof invoiceSchema>;

export const invoiceListQuerySchema = z.object({
  status: z.enum(['DRAFT', 'OPEN', 'PARTIAL', 'PAID', 'VOID', 'UNPAID']).optional(),
  customerId: z.string().optional(),
  overdue: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  contactName: optionalText,
  email: z.string().trim().email().nullish().or(z.literal('').transform(() => null)),
  phone: optionalText,
  addressLine1: optionalText,
  city: optionalText,
  state: optionalText,
  postalCode: optionalText,
  paymentTerms: z.enum(['DUE_ON_RECEIPT', 'NET_15', 'NET_30', 'NET_45']).default('NET_30'),
  notes: optionalText,
});

// ── Periods, depreciation ───────────────────────────────────────────────

export const reopenPeriodSchema = z.object({ reason: z.string().trim().min(5, 'Explain why the period is being reopened').max(300) });
export const reviewPeriodSchema = z.object({ notes: z.string().trim().max(300).optional() });
export const depreciationRunSchema = z.object({ month: isoMonth });
export const yearQuerySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });
export const monthQuerySchema = z.object({ month: isoMonth.optional() });

// ── Budgets ─────────────────────────────────────────────────────────────

export const budgetCreateSchema = z.object({
  name: z.string().trim().min(3).max(80),
  fiscalYear: z.number().int().min(2000).max(2100),
  basis: z.enum(['blank', 'prior-year']).default('blank'),
  growthBps: z.number().int().min(-5_000).max(10_000).default(0),
  notes: optionalText,
});

export const budgetLinesSchema = z.object({
  cells: z.array(z.object({ accountId: z.string().min(1), month: isoMonth, amountCents: nonNegativeCents })).min(1).max(2_000),
});

export const budgetStatusSchema = z.object({ status: z.enum(BUDGET_STATUSES) });

// ── Banking ─────────────────────────────────────────────────────────────

export const bankImportSchema = z.object({ csv: z.string().min(1, 'Paste or upload a statement').max(500_000) });
export const bankTxnQuerySchema = z.object({
  status: z.enum(['UNMATCHED', 'MATCHED', 'IGNORED']).optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
});
export const bankMatchSchema = z.object({ lineId: z.string().min(1) });
export const bankIgnoreSchema = z.object({ ignore: z.boolean().default(true) });
export const bankCreateEntrySchema = z.object({ accountId: z.string().min(1, 'Choose an account'), memo: z.string().trim().max(200).optional() });
export const reconciliationStartSchema = z.object({ cashAccountId: z.string().min(1), statementDate: isoDay, statementBalanceCents: centsSchema });
