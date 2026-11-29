import { z } from 'zod';
import { PAYMENT_TERMS, VENDOR_CATEGORIES, VENDOR_CONTRACT_TYPES } from '../constants/statuses';
import { isoDay, nonNegativeCents, positiveCents } from './finance';

const text = (max = 120) => z.string().trim().max(max).nullish();
const quantity = z.number().int('Quantities are whole units').min(1, 'Quantity must be at least 1').max(100_000);

export const vendorCreateSchema = z.object({
  name: z.string().trim().min(2, 'Company name is required').max(120),
  category: z.enum(VENDOR_CATEGORIES),
  contactName: text(80),
  email: z.string().trim().email('Enter a valid email').nullish().or(z.literal('').transform(() => null)),
  phone: text(30),
  website: text(120),
  addressLine1: text(),
  city: text(60),
  state: text(2),
  postalCode: text(10),
  paymentTerms: z.enum(PAYMENT_TERMS),
  accountNumber: text(40),
  taxIdRef: text(20),
  w9OnFile: z.boolean().default(false),
  requiresPo: z.boolean().default(false),
  notes: text(1000),
});
export type VendorCreateInput = z.infer<typeof vendorCreateSchema>;
export const vendorUpdateSchema = vendorCreateSchema.partial();

export const vendorListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(),
  status: z.string().optional(),
});

export const vendorStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'ON_HOLD', 'INACTIVE']),
  reason: z.string().trim().min(3, 'Give a reason').max(300),
});

export const vendorNoteSchema = z.object({ body: z.string().trim().min(2).max(2000) });

export const vendorContractSchema = z.object({
  title: z.string().trim().min(3).max(120),
  type: z.enum(VENDOR_CONTRACT_TYPES),
  startDate: isoDay,
  endDate: isoDay.nullish(),
  autoRenew: z.boolean().default(false),
  annualValueCents: nonNegativeCents.nullish(),
  terms: text(1000),
});

export const purchaseItemSchema = z.object({
  sku: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  unit: z.string().trim().min(1).max(30),
  unitPriceCents: positiveCents,
  accountId: z.string().optional(),
  isActive: z.boolean().default(true),
});

const requestLine = z.object({
  itemId: z.string().nullish(),
  description: z.string().trim().min(2).max(160),
  quantity,
  estUnitCents: nonNegativeCents,
});

export const purchaseRequestCreateSchema = z.object({
  requestedById: z.string().optional(),
  vendorId: z.string().nullish(),
  neededBy: isoDay.nullish(),
  justification: z.string().trim().min(5, 'Say why this is needed').max(1000),
  lines: z.array(requestLine).min(1, 'Add at least one item'),
});
export type PurchaseRequestCreateInput = z.infer<typeof purchaseRequestCreateSchema>;

export const purchaseRequestReviewSchema = z
  .object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().max(500).nullish() })
  .refine((v) => v.decision === 'APPROVED' || (v.note && v.note.length >= 3), { message: 'Explain why the request is rejected', path: ['note'] });

export const convertRequestSchema = z.object({ vendorId: z.string().optional(), expectedDate: isoDay.optional() });

const poLine = z.object({
  itemId: z.string().nullish(),
  description: z.string().trim().min(2).max(160),
  unit: z.string().trim().max(30).default('each'),
  accountId: z.string().optional(),
  quantity,
  unitPriceCents: positiveCents,
});

export const purchaseOrderSchema = z
  .object({
    vendorId: z.string().min(1, 'Choose a vendor'),
    orderDate: isoDay,
    expectedDate: isoDay,
    notes: text(1000),
    lines: z.array(poLine).min(1, 'Add at least one line'),
  })
  .refine((v) => v.expectedDate >= v.orderDate, { message: 'Expected delivery cannot be before the order date', path: ['expectedDate'] });
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;

export const poListQuerySchema = z.object({ status: z.string().optional(), vendorId: z.string().optional(), q: z.string().trim().max(60).optional() });
export const poDecisionSchema = z.object({ note: z.string().trim().max(500).nullish() });
export const poCancelSchema = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(300) });

export const goodsReceiptSchema = z.object({
  receivedOn: isoDay,
  receivedById: z.string().nullish(),
  notes: text(500),
  lines: z
    .array(z.object({ poLineId: z.string(), quantityReceived: z.number().int().min(0), quantityRejected: z.number().int().min(0).default(0), note: text(200) }))
    .min(1),
});
export type GoodsReceiptInput = z.infer<typeof goodsReceiptSchema>;

const invoiceLine = z.object({
  poLineId: z.string().nullish(),
  accountId: z.string().optional(),
  description: z.string().trim().min(2).max(160),
  quantity: quantity.nullish(),
  unitPriceCents: positiveCents.nullish(),
  amountCents: positiveCents.optional(),
});

export const vendorInvoiceSchema = z.object({
  vendorId: z.string().min(1),
  purchaseOrderId: z.string().nullish(),
  billNumber: z.string().trim().min(1, 'Enter the vendor’s invoice number').max(40),
  issueDate: isoDay,
  dueDate: isoDay.nullish(),
  description: z.string().trim().min(2).max(160),
  memo: text(500),
  lines: z.array(invoiceLine).min(1),
});
export type VendorInvoiceInput = z.infer<typeof vendorInvoiceSchema>;

export const vendorInvoiceListQuerySchema = z.object({ status: z.string().optional(), match: z.string().optional(), vendorId: z.string().optional() });
export const acceptIssueSchema = z.object({ note: z.string().trim().min(3, 'Explain why the difference is acceptable').max(500) });
export const batchPaySchema = z.object({
  date: isoDay,
  method: z.enum(['ACH', 'CHECK', 'CARD', 'CASH']).default('ACH'),
  billIds: z.array(z.string()).min(1, 'Select at least one invoice'),
});
