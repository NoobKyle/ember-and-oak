import type { Request, RequestHandler } from 'express';
import { getAccountingContext, type AccountingContext } from '../services/accounting/context';
import * as alerts from '../services/inventory/alerts';
import * as items from '../services/inventory/items';
import * as txns from '../services/inventory/transactions';
import * as valuation from '../services/inventory/valuation';
import * as register from '../services/assets/register';
import * as maintenance from '../services/assets/maintenance';
import { prisma } from '../database/client';
import { sendSuccess } from '../utils/response';

type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as Q;
const p = (req: Request, key = 'id') => String(req.params[key]);

const handle =
  (fn: (ctx: AccountingContext, req: Request) => Promise<unknown>, status = 200): RequestHandler =>
  async (req, res) =>
    sendSuccess(res, await fn(await getAccountingContext(), req), status);

/** Runs a mutation, then responds with the fresh read model for the record. */
const thenRead =
  (mutate: (ctx: AccountingContext, req: Request) => Promise<{ id: string } | unknown>, read: (ctx: AccountingContext, id: string) => Promise<unknown>, idFrom: (req: Request, r: unknown) => string = (req) => p(req), status = 200): RequestHandler =>
  async (req, res) => {
    const ctx = await getAccountingContext();
    const result = await mutate(ctx, req);
    sendSuccess(res, await read(ctx, idFrom(req, result)), status);
  };
const newId = (_req: Request, r: unknown) => (r as { id: string }).id;

// ── Inventory ──
const readItem = (ctx: AccountingContext, id: string) => items.getItem(ctx.companyId, id);
export const overview = handle((ctx) => valuation.inventoryOverview(ctx.companyId, ctx.businessDate));
export const listItems = handle((ctx, req) => items.listItems(ctx.companyId, q(req)));
export const getItem = handle((ctx, req) => readItem(ctx, p(req)));
export const createItem = thenRead((ctx, req) => items.createItem(ctx, req.body), readItem, newId, 201);
export const updateItem = thenRead((ctx, req) => items.updateItem(ctx, p(req), req.body), readItem);
export const listLocations = handle((ctx) => items.listLocations(ctx.companyId));
export const listTransactions = handle((ctx, req) => txns.listTransactions(ctx.companyId, q(req)));
export const getTransaction = handle((ctx, req) => txns.getTransaction(ctx.companyId, p(req)));
export const createTransaction = thenRead((ctx, req) => txns.createTransaction(ctx, req.body), (ctx, id) => txns.getTransaction(ctx.companyId, id), newId, 201);
export const submitCount = handle((ctx, req) => txns.submitCount(ctx, req.body), 201);
export const reviewDiscrepancy = handle((ctx, req) => txns.reviewDiscrepancy(ctx, p(req), req.body.note));
export const listAlerts = handle((ctx) => alerts.inventoryAlerts(prisma, ctx.companyId, ctx.businessDate));
export const reorder = handle((ctx, req) => alerts.reorder(ctx, req.body), 201);
export const getValuation = handle((ctx, req) => valuation.inventoryValuation(ctx.companyId, ctx.businessDate, q(req).asOf));

// ── Fixed assets ──
const readAsset = (ctx: AccountingContext, id: string) => register.getAsset(ctx.companyId, id, ctx.businessDate);
export const listAssets = handle((ctx, req) => register.listAssets(ctx.companyId, ctx.businessDate, q(req)));
export const getAsset = handle((ctx, req) => readAsset(ctx, p(req)));
export const createAsset = thenRead((ctx, req) => register.createAsset(ctx, req.body), readAsset, newId, 201);
export const updateAsset = thenRead((ctx, req) => register.updateAsset(ctx, p(req), req.body), readAsset);

const readTask = (ctx: AccountingContext, id: string) => maintenance.getMaintenance(ctx.companyId, id, ctx.businessDate);
export const listMaintenance = handle((ctx, req) => maintenance.listMaintenance(ctx.companyId, ctx.businessDate, q(req)));
export const getMaintenance = handle((ctx, req) => readTask(ctx, p(req)));
export const createMaintenance = thenRead((ctx, req) => maintenance.createMaintenance(ctx, req.body), readTask, newId, 201);
export const updateMaintenance = thenRead((ctx, req) => maintenance.updateMaintenance(ctx, p(req), req.body), readTask);
export const completeMaintenance = thenRead((ctx, req) => maintenance.completeMaintenance(ctx, p(req), req.body), readTask);
