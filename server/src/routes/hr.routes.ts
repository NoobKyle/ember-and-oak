import {
  checklistToggleSchema,
  compensationSchema,
  copyWeekSchema,
  employeeCreateSchema,
  employeeListQuerySchema,
  employeeUpdateSchema,
  handbookAckSchema,
  hrDocumentCreateSchema,
  hrDocumentQuerySchema,
  idParamSchema,
  leaveCreateSchema,
  leaveDecisionSchema,
  leaveListQuerySchema,
  payrollItemUpdateSchema,
  payrollPaySchema,
  payrollRunCreateSchema,
  promoteSchema,
  shiftSchema,
  statusChangeSchema,
  terminateSchema,
  timeDecisionSchema,
  timeEntrySchema,
  weekQuerySchema,
} from '@ember/shared';
import { Router } from 'express';
import { z } from 'zod';
import * as c from '../controllers/hr.controller';
import { validate } from '../middleware/validate';

const byId = { params: idParamSchema };

/** /api/hr: people, payroll, scheduling, time and HR documents. */
export const hrRouter = Router();

hrRouter.get('/overview', c.overview);

hrRouter.get('/employees', validate({ query: employeeListQuerySchema }), c.listEmployees);
hrRouter.post('/employees', validate({ body: employeeCreateSchema }), c.createEmployee);
hrRouter.get('/employees/:id', validate(byId), c.getEmployee);
hrRouter.patch('/employees/:id', validate({ ...byId, body: employeeUpdateSchema }), c.updateEmployee);
hrRouter.post('/employees/:id/promote', validate({ ...byId, body: promoteSchema }), c.promote);
hrRouter.post('/employees/:id/compensation', validate({ ...byId, body: compensationSchema }), c.compensation);
hrRouter.post('/employees/:id/status', validate({ ...byId, body: statusChangeSchema }), c.status);
hrRouter.post('/employees/:id/terminate', validate({ ...byId, body: terminateSchema }), c.terminate);
hrRouter.post('/employees/:id/checklist/:taskId', validate({ params: z.object({ id: z.string(), taskId: z.string() }), body: checklistToggleSchema }), c.toggleTask);
hrRouter.post('/employees/:id/onboarding/agreement', validate(byId), c.generateAgreement);
hrRouter.post('/employees/:id/onboarding/handbook', validate({ ...byId, body: handbookAckSchema }), c.acknowledgeHandbook);
hrRouter.post('/employees/:id/onboarding/activate', validate(byId), c.activate);

hrRouter.get('/payroll-runs', c.listRuns);
hrRouter.post('/payroll-runs', validate({ body: payrollRunCreateSchema }), c.createRun);
hrRouter.get('/payroll-runs/:id', validate(byId), c.getRun);
hrRouter.patch('/payroll-runs/:id/items/:itemId', validate({ params: z.object({ id: z.string(), itemId: z.string() }), body: payrollItemUpdateSchema }), c.updateRunItem);
hrRouter.post('/payroll-runs/:id/approve', validate(byId), c.approveRun);
hrRouter.post('/payroll-runs/:id/pay', validate({ ...byId, body: payrollPaySchema }), c.payRun);
hrRouter.delete('/payroll-runs/:id', validate(byId), c.deleteRun);

hrRouter.get('/schedule', validate({ query: weekQuerySchema }), c.schedule);
hrRouter.post('/shifts', validate({ body: shiftSchema }), c.createShift);
hrRouter.patch('/shifts/:id', validate({ ...byId, body: shiftSchema.partial() }), c.updateShift);
hrRouter.delete('/shifts/:id', validate(byId), c.deleteShift);
hrRouter.post('/shifts/copy-week', validate({ body: copyWeekSchema }), c.copyWeek);

hrRouter.get('/timesheets', validate({ query: weekQuerySchema }), c.timesheets);
hrRouter.post('/time-entries', validate({ body: timeEntrySchema }), c.createTimeEntry);
hrRouter.patch('/time-entries/:id', validate({ ...byId, body: timeEntrySchema.partial() }), c.updateTimeEntry);
hrRouter.post('/time-entries/decision', validate({ body: timeDecisionSchema }), c.decideTime);

hrRouter.get('/leave', validate({ query: leaveListQuerySchema }), c.listLeave);
hrRouter.post('/leave', validate({ body: leaveCreateSchema }), c.createLeave);
hrRouter.post('/leave/:id/decision', validate({ ...byId, body: leaveDecisionSchema }), c.decideLeave);

hrRouter.get('/documents', validate({ query: hrDocumentQuerySchema }), c.listDocuments);
hrRouter.post('/documents', validate({ body: hrDocumentCreateSchema }), c.createDocument);
hrRouter.get('/documents/:id', validate(byId), c.getDocument);
