import type { Request, RequestHandler } from 'express';
import { prisma } from '../database/client';
import { getAccountingContext, type AccountingContext } from '../services/accounting/context';
import * as maintenance from '../services/assets/maintenance';
import * as calendar from '../services/compliance/calendar';
import * as contracts from '../services/legal/contracts';
import * as legal from '../services/legal/overview';
import * as records from '../services/legal/records';
import * as checklists from '../services/operations/checklists';
import * as incidents from '../services/operations/incidents';
import * as reports from '../services/operations/reports';
import * as sops from '../services/operations/sops';
import * as tasks from '../services/operations/tasks';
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
  (mutate: (ctx: AccountingContext, req: Request) => Promise<unknown>, read: (ctx: AccountingContext, id: string) => Promise<unknown>, idFrom: (req: Request, r: unknown) => string = (req) => p(req), status = 200): RequestHandler =>
  async (req, res) => {
    const ctx = await getAccountingContext();
    const result = await mutate(ctx, req);
    sendSuccess(res, await read(ctx, idFrom(req, result)), status);
  };
const newId = (_req: Request, r: unknown) => (r as { id: string }).id;

// ── Operations ──
export const overview = handle((ctx) => reports.operationsOverview(ctx.companyId, ctx.businessDate));

const readSop = (ctx: AccountingContext, id: string) => sops.getSop(ctx.companyId, id, ctx.businessDate);
export const listSops = handle((ctx, req) => sops.listSops(ctx.companyId, ctx.businessDate, q(req)));
export const getSop = handle((ctx, req) => readSop(ctx, p(req)));
export const createSop = thenRead((ctx, req) => sops.createSop(ctx, req.body), readSop, newId, 201);
export const updateSop = thenRead((ctx, req) => sops.updateSop(ctx, p(req), req.body), readSop);
export const reviseSop = thenRead((ctx, req) => sops.reviseSop(ctx, p(req), req.body), readSop, (req) => p(req), 201);
export const updateSopDraft = thenRead((ctx, req) => sops.updateDraft(ctx, p(req), req.body), readSop);
export const submitSop = thenRead((ctx, req) => sops.submitSop(ctx, p(req), req.body.actorEmployeeId), readSop);
export const reviewSop = thenRead((ctx, req) => sops.reviewSop(ctx, p(req), req.body), readSop);
export const confirmSopReview = thenRead((ctx, req) => sops.confirmSopReview(ctx, p(req), req.body.actorEmployeeId), readSop);
export const archiveSop = thenRead((ctx, req) => sops.archiveSop(ctx, p(req), req.body.actorEmployeeId, req.body.reason), readSop);
export const restoreSop = thenRead((ctx, req) => sops.restoreSop(ctx, p(req), req.body.actorEmployeeId), readSop);

export const listRuns = handle((ctx, req) => checklists.listRuns(ctx.companyId, q(req).date ?? ctx.businessDate, ctx.businessDate));
export const getRun = handle((ctx, req) => checklists.getRun(ctx.companyId, p(req), ctx.businessDate));
export const updateRunItem = handle((ctx, req) => checklists.updateRunItem(ctx, p(req), p(req, 'itemId'), req.body));
export const completeRun = handle((ctx, req) => checklists.completeRun(ctx, p(req), req.body));
export const raiseFromItem = handle((ctx, req) => checklists.raiseMaintenanceFromItem(ctx, p(req), p(req, 'itemId'), req.body), 201);
export const checklistHistory = handle((ctx, req) => checklists.checklistHistory(ctx.companyId, ctx.businessDate, q(req)));
export const equipmentStatus = handle((ctx) => checklists.equipmentStatus(ctx.companyId, ctx.businessDate));

const readTask = (ctx: AccountingContext, id: string) => tasks.getTask(ctx.companyId, id, ctx.businessDate);
export const listTasks = handle((ctx, req) => tasks.listTasks(ctx.companyId, ctx.businessDate, q(req)));
export const getTask = handle((ctx, req) => readTask(ctx, p(req)));
export const createTask = thenRead((ctx, req) => tasks.createTask(prisma, ctx, { ...req.body, createdById: req.body.createdById ?? null }), readTask, newId, 201);
export const updateTask = thenRead((ctx, req) => tasks.updateTask(ctx, p(req), req.body), readTask);
export const actOnTask = thenRead((ctx, req) => tasks.actOnTask(ctx, p(req), req.body), readTask);

export const getDailyReport = handle((ctx, req) => reports.dailyReport(ctx.companyId, p(req, 'date'), ctx.businessDate));
export const employeeOperations = handle((ctx, req) => reports.employeeOperations(ctx.companyId, p(req), ctx.businessDate));
export const saveDailyNotes = handle((ctx, req) => reports.saveDailyNotes(ctx, p(req, 'date'), req.body));

const readIncident = (ctx: AccountingContext, id: string) => incidents.getIncident(ctx.companyId, id, ctx.businessDate);
export const listIncidents = handle((ctx, req) => incidents.listIncidents(ctx.companyId, q(req)));
export const getIncident = handle((ctx, req) => readIncident(ctx, p(req)));
export const createIncident = thenRead((ctx, req) => incidents.createIncident(ctx, req.body), readIncident, newId, 201);
export const updateIncident = thenRead((ctx, req) => incidents.updateIncident(ctx, p(req), req.body), readIncident);
export const setIncidentStatus = thenRead((ctx, req) => incidents.setIncidentStatus(ctx, p(req), req.body), readIncident);

const readMaint = (ctx: AccountingContext, id: string) => maintenance.getMaintenance(ctx.companyId, id, ctx.businessDate);
export const transitionMaintenance = thenRead((ctx, req) => maintenance.transitionMaintenance(ctx, p(req), req.body), readMaint);

// ── Legal & compliance ──
export const legalOverview = handle((ctx) => legal.legalOverview(ctx.companyId, ctx.businessDate));

const readRecord = (ctx: AccountingContext, id: string) => records.getRecord(ctx.companyId, id, ctx.businessDate);
export const listRecords = handle((ctx, req) => records.listRecords(ctx.companyId, ctx.businessDate, q(req)));
export const getRecord = handle((ctx, req) => readRecord(ctx, p(req)));
export const createRecord = thenRead((ctx, req) => records.createRecord(ctx, req.body), readRecord, newId, 201);
export const updateRecord = thenRead((ctx, req) => records.updateRecord(ctx, p(req), req.body), readRecord);
export const renewRecord = thenRead((ctx, req) => records.renewRecord(ctx, p(req), req.body), readRecord, newId, 201);

const readInspection = (ctx: AccountingContext, id: string) => records.getInspection(ctx.companyId, id);
export const listInspections = handle((ctx) => records.listInspections(ctx.companyId));
export const getInspection = handle((ctx, req) => readInspection(ctx, p(req)));
export const createInspection = thenRead((ctx, req) => records.createInspection(ctx, req.body), readInspection, newId, 201);
export const correctViolation = thenRead((ctx, req) => records.correctViolation(ctx, p(req), req.body.index, req.body.correctedOn), readInspection);

const readContract = (ctx: AccountingContext, id: string) => contracts.getContract(ctx.companyId, id, ctx.businessDate);
export const listContracts = handle((ctx, req) => contracts.listContracts(ctx.companyId, ctx.businessDate, q(req)));
export const getContract = handle((ctx, req) => readContract(ctx, p(req)));
export const createContract = thenRead((ctx, req) => contracts.createContract(ctx, req.body), readContract, newId, 201);
export const updateContract = thenRead((ctx, req) => contracts.updateContract(ctx, p(req), req.body), readContract);
export const renewContract = thenRead((ctx, req) => contracts.renewContract(ctx, p(req), req.body), readContract);

const readPolicy = (ctx: AccountingContext, id: string) => contracts.getPolicy(ctx.companyId, id, ctx.businessDate);
export const listPolicies = handle((ctx, req) => contracts.listPolicies(ctx.companyId, ctx.businessDate, q(req).includePast === 'true'));
export const getPolicy = handle((ctx, req) => readPolicy(ctx, p(req)));
export const renewPolicy = thenRead((ctx, req) => contracts.renewPolicy(ctx, p(req), req.body), readPolicy, newId, 201);

export const getCalendar = handle((ctx, req) => calendar.complianceCalendar(prisma, ctx.companyId, ctx.businessDate, q(req)));
export const listFilings = handle((ctx, req) => calendar.listFilings(ctx.companyId, q(req)));
const readFiling = (ctx: AccountingContext, id: string) => calendar.getFiling(ctx.companyId, id, ctx.businessDate);
export const getFiling = handle((ctx, req) => readFiling(ctx, p(req)));
export const createFiling = thenRead((ctx, req) => calendar.createFiling(ctx, req.body), readFiling, newId, 201);
export const completeFiling = thenRead((ctx, req) => calendar.completeFiling(ctx, p(req), req.body), readFiling);
export const syncReminders = handle((ctx) => calendar.syncReminders(prisma, ctx.companyId, ctx.businessDate));

export const listDocuments = handle((ctx, req) => legal.listDocuments(ctx.companyId, ctx.businessDate, q(req)));
export const getDocument = handle((ctx, req) => legal.getDocument(ctx.companyId, p(req), ctx.businessDate));
