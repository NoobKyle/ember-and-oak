import type { Request, RequestHandler } from 'express';
import { getAccountingContext } from '../services/accounting/context';
import * as employees from '../services/hr/employees';
import * as hr from '../services/hr/hr';
import * as payroll from '../services/hr/payrollRuns';
import * as time from '../services/hr/time';
import { sendSuccess } from '../utils/response';

// Query strings are validated and coerced by each route's Zod schema.
type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as Q;
const id = (req: Request) => String(req.params.id);

export const overview: RequestHandler = async (_req, res) => sendSuccess(res, await hr.hrOverview(await getAccountingContext()));

// Employees
export const listEmployees: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await employees.listEmployees(ctx.companyId, q(req)));
};
export const getEmployee: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await employees.getProfile(ctx.companyId, id(req), ctx.businessDate));
};
const respondProfile = async (req: Request, res: Parameters<RequestHandler>[1], status = 200) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await employees.getProfile(ctx.companyId, id(req), ctx.businessDate), status);
};
export const createEmployee: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const e = await employees.createEmployee(ctx, req.body);
  sendSuccess(res, await employees.getProfile(ctx.companyId, e.id, ctx.businessDate), 201);
};
export const updateEmployee: RequestHandler = async (req, res) => {
  await employees.updateProfile(await getAccountingContext(), id(req), req.body);
  await respondProfile(req, res);
};
export const promote: RequestHandler = async (req, res) => {
  await employees.promote(await getAccountingContext(), id(req), req.body);
  await respondProfile(req, res);
};
export const compensation: RequestHandler = async (req, res) => {
  await employees.changeCompensation(await getAccountingContext(), id(req), req.body);
  await respondProfile(req, res);
};
export const status: RequestHandler = async (req, res) => {
  await employees.changeStatus(await getAccountingContext(), id(req), req.body);
  await respondProfile(req, res);
};
export const terminate: RequestHandler = async (req, res) => {
  await employees.terminate(await getAccountingContext(), id(req), req.body);
  await respondProfile(req, res);
};
export const toggleTask: RequestHandler = async (req, res) => {
  await employees.setChecklistTask(await getAccountingContext(), id(req), String(req.params.taskId), req.body.done);
  await respondProfile(req, res);
};
export const generateAgreement: RequestHandler = async (req, res) => {
  await employees.generateAgreement(await getAccountingContext(), id(req));
  await respondProfile(req, res, 201);
};
export const acknowledgeHandbook: RequestHandler = async (req, res) => {
  await employees.acknowledgeHandbook(await getAccountingContext(), id(req), req.body.date);
  await respondProfile(req, res);
};
export const activate: RequestHandler = async (req, res) => {
  await employees.activate(await getAccountingContext(), id(req));
  await respondProfile(req, res);
};

// Payroll
export const listRuns: RequestHandler = async (_req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, { runs: await payroll.listRuns(ctx.companyId), next: await payroll.nextPeriod(ctx.companyId) });
};
export const getRun: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await payroll.getRun(ctx.companyId, id(req)));
};
export const createRun: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const run = await payroll.createRun(ctx, req.body);
  sendSuccess(res, await payroll.getRun(ctx.companyId, run.id), 201);
};
export const updateRunItem: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payroll.updateItem(ctx, id(req), String(req.params.itemId), req.body);
  sendSuccess(res, await payroll.getRun(ctx.companyId, id(req)));
};
export const approveRun: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payroll.approveRun(ctx, id(req));
  sendSuccess(res, await payroll.getRun(ctx.companyId, id(req)));
};
export const payRun: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  await payroll.payRun(ctx, id(req), req.body);
  sendSuccess(res, await payroll.getRun(ctx.companyId, id(req)));
};
export const deleteRun: RequestHandler = async (req, res) => {
  await payroll.deleteRun(await getAccountingContext(), id(req));
  res.status(204).end();
};

// Schedule & timesheets
export const schedule: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await time.weekSchedule(ctx.companyId, q(req).week ?? ctx.businessDate));
};
export const createShift: RequestHandler = async (req, res) => sendSuccess(res, await time.createShift(await getAccountingContext(), req.body), 201);
export const updateShift: RequestHandler = async (req, res) => sendSuccess(res, await time.updateShift(await getAccountingContext(), id(req), req.body));
export const deleteShift: RequestHandler = async (req, res) => {
  await time.deleteShift(await getAccountingContext(), id(req));
  res.status(204).end();
};
export const copyWeek: RequestHandler = async (req, res) => sendSuccess(res, await time.copyWeek(await getAccountingContext(), req.body.fromWeek, req.body.toWeek));
export const timesheets: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await time.weekTimesheets(ctx.companyId, q(req).week ?? ctx.businessDate, ctx.businessDate));
};
export const createTimeEntry: RequestHandler = async (req, res) => sendSuccess(res, await time.createTimeEntry(await getAccountingContext(), req.body), 201);
export const updateTimeEntry: RequestHandler = async (req, res) => sendSuccess(res, await time.updateTimeEntry(await getAccountingContext(), id(req), req.body));
export const decideTime: RequestHandler = async (req, res) => sendSuccess(res, await time.decideTimeEntries(await getAccountingContext(), req.body.ids, req.body.decision));

// Leave & documents
export const listLeave: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await hr.listLeave(ctx.companyId, q(req)));
};
export const createLeave: RequestHandler = async (req, res) => sendSuccess(res, await hr.createLeave(await getAccountingContext(), req.body), 201);
export const decideLeave: RequestHandler = async (req, res) => sendSuccess(res, await hr.decideLeave(await getAccountingContext(), id(req), req.body.decision, req.body.note));
export const listDocuments: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await hr.listHrDocuments(ctx.companyId, q(req)));
};
export const getDocument: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  sendSuccess(res, await hr.getDocument(ctx.companyId, id(req)));
};
export const createDocument: RequestHandler = async (req, res) => {
  const ctx = await getAccountingContext();
  const d = await hr.createHrDocument(ctx, req.body);
  sendSuccess(res, await hr.getDocument(ctx.companyId, d.id), 201);
};
