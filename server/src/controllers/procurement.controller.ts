import type { Request, RequestHandler } from 'express';
import { getAccountingContext, type AccountingContext } from '../services/accounting/context';
import { payBill } from '../services/accounting/payables';
import * as insights from '../services/procurement/insights';
import * as invoices from '../services/procurement/invoices';
import * as orders from '../services/procurement/orders';
import * as requests from '../services/procurement/requests';
import * as vendors from '../services/procurement/vendors';
import { sendSuccess } from '../utils/response';

// Query strings are validated and coerced by each route's Zod schema.
type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as Q;
const p = (req: Request, key = 'id') => String(req.params[key]);

/** Runs `fn` with the accounting context and sends its result. */
const handle =
  (fn: (ctx: AccountingContext, req: Request) => Promise<unknown>, status = 200): RequestHandler =>
  async (req, res) =>
    sendSuccess(res, await fn(await getAccountingContext(), req), status);

/** Runs a mutation, then responds with a fresh read model. */
const thenRead =
  (mutate: (ctx: AccountingContext, req: Request) => Promise<unknown>, read: (ctx: AccountingContext, id: string) => Promise<unknown>, idFrom: (req: Request, result: unknown) => string = (req) => p(req), status = 200): RequestHandler =>
  async (req, res) => {
    const ctx = await getAccountingContext();
    const result = await mutate(ctx, req);
    sendSuccess(res, await read(ctx, idFrom(req, result)), status);
  };

const readVendor = (ctx: AccountingContext, id: string) => vendors.getVendorProfile(ctx.companyId, id, ctx.businessDate);
const readOrder = (ctx: AccountingContext, id: string) => orders.getOrder(ctx.companyId, id, ctx.businessDate);
const readInvoice = (ctx: AccountingContext, id: string) => invoices.getInvoice(ctx.companyId, id, ctx.businessDate);
const newId = (_req: Request, r: unknown) => (r as { id: string }).id;

export const overview = handle((ctx) => insights.procurementOverview(ctx.companyId, ctx.businessDate));
export const performance = handle((ctx) => insights.vendorPerformance(ctx.companyId, ctx.businessDate));

// Vendors
export const listVendors = handle((ctx, req) => vendors.listVendors(ctx.companyId, ctx.businessDate, q(req)));
export const getVendor = handle((ctx, req) => readVendor(ctx, p(req)));
export const createVendor = thenRead((ctx, req) => vendors.createVendor(ctx, req.body), readVendor, newId, 201);
export const updateVendor = thenRead((ctx, req) => vendors.updateVendor(ctx, p(req), req.body), readVendor);
export const setVendorStatus = thenRead((ctx, req) => vendors.setVendorStatus(ctx, p(req), req.body.status, req.body.reason), readVendor);
export const addNote = thenRead((ctx, req) => vendors.addVendorNote(ctx, p(req), req.body.body), readVendor, undefined, 201);
export const createContract = thenRead((ctx, req) => vendors.saveContract(ctx, p(req), req.body), readVendor, undefined, 201);
export const updateContract = thenRead((ctx, req) => vendors.saveContract(ctx, p(req), req.body, p(req, 'contractId')), readVendor);
export const deleteContract = thenRead((ctx, req) => vendors.deleteContract(ctx, p(req), p(req, 'contractId')), readVendor);
export const createItem = thenRead((ctx, req) => vendors.saveItem(ctx, p(req), req.body), readVendor, undefined, 201);
export const updateItem = thenRead((ctx, req) => vendors.saveItem(ctx, p(req), req.body, p(req, 'itemId')), readVendor);
export const catalog = handle((ctx, req) => vendors.vendorCatalog(ctx.companyId, p(req)));

// Purchase requests
export const listRequests = handle((ctx, req) => requests.listRequests(ctx.companyId, q(req)));
export const createRequest = handle((ctx, req) => requests.createRequest(ctx, req.body), 201);
export const reviewRequest = handle((ctx, req) => requests.reviewRequest(ctx, p(req), req.body.decision, req.body.note));
export const convertRequest = thenRead((ctx, req) => requests.convertRequest(ctx, p(req), req.body), readOrder, newId, 201);

// Purchase orders
export const listOrders = handle((ctx, req) => orders.listOrders(ctx.companyId, ctx.businessDate, q(req)));
export const getOrder = handle((ctx, req) => readOrder(ctx, p(req)));
export const createOrder = thenRead((ctx, req) => orders.createOrder(ctx, req.body), readOrder, newId, 201);
export const updateOrder = thenRead((ctx, req) => orders.updateOrder(ctx, p(req), req.body), readOrder);
export const deleteOrder: RequestHandler = async (req, res) => {
  await orders.deleteOrder(await getAccountingContext(), p(req));
  res.status(204).end();
};
export const submitOrder = thenRead((ctx, req) => orders.submitOrder(ctx, p(req)), readOrder);
export const approveOrder = thenRead((ctx, req) => orders.approveOrder(ctx, p(req), req.body?.note), readOrder);
export const rejectOrder = thenRead((ctx, req) => orders.rejectOrder(ctx, p(req), req.body?.note), readOrder);
export const markOrdered = thenRead((ctx, req) => orders.markOrdered(ctx, p(req)), readOrder);
export const cancelOrder = thenRead((ctx, req) => orders.cancelOrder(ctx, p(req), req.body.reason), readOrder);
export const receiveOrder = thenRead((ctx, req) => orders.receiveOrder(ctx, p(req), req.body), readOrder, undefined, 201);
export const invoiceDraft = handle((ctx, req) => invoices.invoiceDraftFromPo(ctx.companyId, p(req)));

// Vendor invoices and matching
export const listInvoices = handle((ctx, req) => invoices.listInvoices(ctx.companyId, ctx.businessDate, q(req)));
export const getInvoice = handle((ctx, req) => readInvoice(ctx, p(req)));
export const createInvoice = thenRead((ctx, req) => invoices.createInvoice(ctx, req.body), readInvoice, newId, 201);
export const updateInvoice = thenRead((ctx, req) => invoices.updateInvoice(ctx, p(req), req.body), readInvoice);
export const rematchInvoice = thenRead((ctx, req) => invoices.rematchInvoice(ctx, p(req)), readInvoice);
export const acceptIssue = thenRead((ctx, req) => invoices.acceptMatchIssue(ctx, p(req), p(req, 'issueId'), req.body.note), readInvoice);
export const approveInvoice = thenRead((ctx, req) => invoices.approveInvoice(ctx, p(req)), readInvoice);
export const voidInvoice = thenRead((ctx, req) => invoices.voidInvoice(ctx, p(req), { reason: req.body.reason }), readInvoice);

// Payments
export const payments = handle((ctx) => insights.paymentsSummary(ctx.companyId, ctx.businessDate));
export const payInvoice = thenRead((ctx, req) => payBill(ctx, p(req), req.body), readInvoice);
export const batchPay = handle((ctx, req) => insights.batchPay(ctx, req.body), 201);
