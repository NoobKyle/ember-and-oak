import {
  acceptIssueSchema,
  batchPaySchema,
  convertRequestSchema,
  goodsReceiptSchema,
  idParamSchema,
  paymentSchema,
  poCancelSchema,
  poDecisionSchema,
  poListQuerySchema,
  purchaseItemSchema,
  purchaseOrderSchema,
  purchaseRequestCreateSchema,
  purchaseRequestReviewSchema,
  vendorContractSchema,
  vendorCreateSchema,
  vendorInvoiceListQuerySchema,
  vendorInvoiceSchema,
  vendorListQuerySchema,
  vendorNoteSchema,
  vendorStatusSchema,
  vendorUpdateSchema,
  voidSchema,
} from '@ember/shared';
import { Router } from 'express';
import { z } from 'zod';
import * as c from '../controllers/procurement.controller';
import { validate } from '../middleware/validate';

const byId = { params: idParamSchema };
const withChild = (key: string) => ({ params: z.object({ id: z.string().min(1), [key]: z.string().min(1) }) });

/** /api/procurement: vendors, purchase requests and orders, receiving, invoice matching and payments. */
export const procurementRouter = Router();

procurementRouter.get('/overview', c.overview);
procurementRouter.get('/performance', c.performance);

procurementRouter.get('/vendors', validate({ query: vendorListQuerySchema }), c.listVendors);
procurementRouter.post('/vendors', validate({ body: vendorCreateSchema }), c.createVendor);
procurementRouter.get('/vendors/:id', validate(byId), c.getVendor);
procurementRouter.patch('/vendors/:id', validate({ ...byId, body: vendorUpdateSchema }), c.updateVendor);
procurementRouter.post('/vendors/:id/status', validate({ ...byId, body: vendorStatusSchema }), c.setVendorStatus);
procurementRouter.post('/vendors/:id/notes', validate({ ...byId, body: vendorNoteSchema }), c.addNote);
procurementRouter.post('/vendors/:id/contracts', validate({ ...byId, body: vendorContractSchema }), c.createContract);
procurementRouter.put('/vendors/:id/contracts/:contractId', validate({ ...withChild('contractId'), body: vendorContractSchema }), c.updateContract);
procurementRouter.delete('/vendors/:id/contracts/:contractId', validate(withChild('contractId')), c.deleteContract);
procurementRouter.get('/vendors/:id/items', validate(byId), c.catalog);
procurementRouter.post('/vendors/:id/items', validate({ ...byId, body: purchaseItemSchema }), c.createItem);
procurementRouter.put('/vendors/:id/items/:itemId', validate({ ...withChild('itemId'), body: purchaseItemSchema }), c.updateItem);

procurementRouter.get('/requests', validate({ query: z.object({ status: z.string().optional() }) }), c.listRequests);
procurementRouter.post('/requests', validate({ body: purchaseRequestCreateSchema }), c.createRequest);
procurementRouter.post('/requests/:id/review', validate({ ...byId, body: purchaseRequestReviewSchema }), c.reviewRequest);
procurementRouter.post('/requests/:id/convert', validate({ ...byId, body: convertRequestSchema }), c.convertRequest);

procurementRouter.get('/orders', validate({ query: poListQuerySchema }), c.listOrders);
procurementRouter.post('/orders', validate({ body: purchaseOrderSchema }), c.createOrder);
procurementRouter.get('/orders/:id', validate(byId), c.getOrder);
procurementRouter.put('/orders/:id', validate({ ...byId, body: purchaseOrderSchema }), c.updateOrder);
procurementRouter.delete('/orders/:id', validate(byId), c.deleteOrder);
procurementRouter.post('/orders/:id/submit', validate(byId), c.submitOrder);
procurementRouter.post('/orders/:id/approve', validate({ ...byId, body: poDecisionSchema.optional() }), c.approveOrder);
procurementRouter.post('/orders/:id/reject', validate({ ...byId, body: poDecisionSchema }), c.rejectOrder);
procurementRouter.post('/orders/:id/order', validate(byId), c.markOrdered);
procurementRouter.post('/orders/:id/cancel', validate({ ...byId, body: poCancelSchema }), c.cancelOrder);
procurementRouter.post('/orders/:id/receipts', validate({ ...byId, body: goodsReceiptSchema }), c.receiveOrder);
procurementRouter.get('/orders/:id/invoice-draft', validate(byId), c.invoiceDraft);

procurementRouter.get('/invoices', validate({ query: vendorInvoiceListQuerySchema }), c.listInvoices);
procurementRouter.post('/invoices', validate({ body: vendorInvoiceSchema }), c.createInvoice);
procurementRouter.get('/invoices/:id', validate(byId), c.getInvoice);
procurementRouter.put('/invoices/:id', validate({ ...byId, body: vendorInvoiceSchema }), c.updateInvoice);
procurementRouter.post('/invoices/:id/match', validate(byId), c.rematchInvoice);
procurementRouter.post('/invoices/:id/issues/:issueId/accept', validate({ ...withChild('issueId'), body: acceptIssueSchema }), c.acceptIssue);
procurementRouter.post('/invoices/:id/approve', validate(byId), c.approveInvoice);
procurementRouter.post('/invoices/:id/void', validate({ ...byId, body: voidSchema }), c.voidInvoice);
procurementRouter.post('/invoices/:id/payments', validate({ ...byId, body: paymentSchema }), c.payInvoice);

procurementRouter.get('/payments', c.payments);
procurementRouter.post('/payments/batch', validate({ body: batchPaySchema }), c.batchPay);
