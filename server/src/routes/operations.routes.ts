import {
  calendarQuerySchema, checklistCompleteSchema, checklistHistoryQuerySchema, checklistItemUpdateSchema, checklistRaiseSchema, checklistRunsQuerySchema,
  complianceCompleteSchema, complianceCreateSchema, contractCreateSchema, contractListQuerySchema, contractRenewSchema, contractUpdateSchema,
  dailyReportNotesSchema, dailyReportParamsSchema, documentListQuerySchema, idParamSchema, incidentCreateSchema, incidentListQuerySchema,
  incidentStatusSchema, incidentUpdateSchema, inspectionCreateSchema, legalRecordCreateSchema, legalRecordListQuerySchema, legalRecordRenewSchema,
  legalRecordUpdateSchema, maintenanceCompleteSchema, maintenanceCreateSchema, maintenanceListQuerySchema, maintenanceTransitionSchema,
  maintenanceUpdateSchema, opsTaskActionSchema, opsTaskCreateSchema, opsTaskListQuerySchema, opsTaskUpdateSchema, policyRenewSchema,
  sopArchiveSchema, sopCreateSchema, sopDraftUpdateSchema, sopListQuerySchema, sopReviewSchema, sopReviseSchema, sopSubmitSchema, sopUpdateSchema,
  violationCorrectSchema,
} from '@ember/shared';
import { Router } from 'express';
import { z } from 'zod';
import * as c from '../controllers/operations.controller';
import * as inv from '../controllers/inventory.controller';
import { validate } from '../middleware/validate';

const byId = { params: idParamSchema };
const runItem = { params: z.object({ id: z.string().min(1), itemId: z.string().min(1) }) };

/** /api/operations: dashboard, SOPs, checklists and logs, tasks, daily report, incidents and maintenance. */
export const operationsRouter = Router();

operationsRouter.get('/overview', c.overview);

operationsRouter.get('/sops', validate({ query: sopListQuerySchema }), c.listSops);
operationsRouter.post('/sops', validate({ body: sopCreateSchema }), c.createSop);
operationsRouter.get('/sops/:id', validate(byId), c.getSop);
operationsRouter.patch('/sops/:id', validate({ ...byId, body: sopUpdateSchema }), c.updateSop);
operationsRouter.post('/sops/:id/revisions', validate({ ...byId, body: sopReviseSchema }), c.reviseSop);
operationsRouter.patch('/sops/:id/draft', validate({ ...byId, body: sopDraftUpdateSchema }), c.updateSopDraft);
operationsRouter.post('/sops/:id/submit', validate({ ...byId, body: sopSubmitSchema }), c.submitSop);
operationsRouter.post('/sops/:id/review', validate({ ...byId, body: sopReviewSchema }), c.reviewSop);
operationsRouter.post('/sops/:id/confirm-review', validate({ ...byId, body: sopSubmitSchema }), c.confirmSopReview);
operationsRouter.post('/sops/:id/archive', validate({ ...byId, body: sopArchiveSchema }), c.archiveSop);
operationsRouter.post('/sops/:id/restore', validate({ ...byId, body: sopSubmitSchema }), c.restoreSop);

operationsRouter.get('/checklists', validate({ query: checklistRunsQuerySchema }), c.listRuns);
operationsRouter.get('/checklists/history', validate({ query: checklistHistoryQuerySchema }), c.checklistHistory);
operationsRouter.get('/equipment', c.equipmentStatus);
operationsRouter.get('/checklists/:id', validate(byId), c.getRun);
operationsRouter.patch('/checklists/:id/items/:itemId', validate({ ...runItem, body: checklistItemUpdateSchema }), c.updateRunItem);
operationsRouter.post('/checklists/:id/items/:itemId/maintenance', validate({ ...runItem, body: checklistRaiseSchema }), c.raiseFromItem);
operationsRouter.post('/checklists/:id/complete', validate({ ...byId, body: checklistCompleteSchema }), c.completeRun);

operationsRouter.get('/tasks', validate({ query: opsTaskListQuerySchema }), c.listTasks);
operationsRouter.post('/tasks', validate({ body: opsTaskCreateSchema }), c.createTask);
operationsRouter.get('/tasks/:id', validate(byId), c.getTask);
operationsRouter.patch('/tasks/:id', validate({ ...byId, body: opsTaskUpdateSchema }), c.updateTask);
operationsRouter.post('/tasks/:id/action', validate({ ...byId, body: opsTaskActionSchema }), c.actOnTask);

operationsRouter.get('/daily-report/:date', validate({ params: dailyReportParamsSchema }), c.getDailyReport);
operationsRouter.put('/daily-report/:date', validate({ params: dailyReportParamsSchema, body: dailyReportNotesSchema }), c.saveDailyNotes);

operationsRouter.get('/people/:id', validate(byId), c.employeeOperations);

operationsRouter.get('/incidents', validate({ query: incidentListQuerySchema }), c.listIncidents);
operationsRouter.post('/incidents', validate({ body: incidentCreateSchema }), c.createIncident);
operationsRouter.get('/incidents/:id', validate(byId), c.getIncident);
operationsRouter.patch('/incidents/:id', validate({ ...byId, body: incidentUpdateSchema }), c.updateIncident);
operationsRouter.post('/incidents/:id/status', validate({ ...byId, body: incidentStatusSchema }), c.setIncidentStatus);

operationsRouter.get('/maintenance', validate({ query: maintenanceListQuerySchema }), inv.listMaintenance);
operationsRouter.post('/maintenance', validate({ body: maintenanceCreateSchema }), inv.createMaintenance);
operationsRouter.get('/maintenance/:id', validate(byId), inv.getMaintenance);
operationsRouter.patch('/maintenance/:id', validate({ ...byId, body: maintenanceUpdateSchema }), inv.updateMaintenance);
operationsRouter.post('/maintenance/:id/resolve', validate({ ...byId, body: maintenanceCompleteSchema }), inv.completeMaintenance);
operationsRouter.post('/maintenance/:id/transition', validate({ ...byId, body: maintenanceTransitionSchema }), c.transitionMaintenance);

/** /api/legal: corporate and regulatory records, inspections, contracts, insurance and the compliance calendar. */
export const legalRouter = Router();

legalRouter.get('/overview', c.legalOverview);
legalRouter.get('/records', validate({ query: legalRecordListQuerySchema }), c.listRecords);
legalRouter.post('/records', validate({ body: legalRecordCreateSchema }), c.createRecord);
legalRouter.get('/records/:id', validate(byId), c.getRecord);
legalRouter.patch('/records/:id', validate({ ...byId, body: legalRecordUpdateSchema }), c.updateRecord);
legalRouter.post('/records/:id/renew', validate({ ...byId, body: legalRecordRenewSchema }), c.renewRecord);

legalRouter.get('/inspections', c.listInspections);
legalRouter.post('/inspections', validate({ body: inspectionCreateSchema }), c.createInspection);
legalRouter.get('/inspections/:id', validate(byId), c.getInspection);
legalRouter.post('/inspections/:id/correct', validate({ ...byId, body: violationCorrectSchema }), c.correctViolation);

legalRouter.get('/contracts', validate({ query: contractListQuerySchema }), c.listContracts);
legalRouter.post('/contracts', validate({ body: contractCreateSchema }), c.createContract);
legalRouter.get('/contracts/:id', validate(byId), c.getContract);
legalRouter.patch('/contracts/:id', validate({ ...byId, body: contractUpdateSchema }), c.updateContract);
legalRouter.post('/contracts/:id/renew', validate({ ...byId, body: contractRenewSchema }), c.renewContract);

legalRouter.get('/insurance', c.listPolicies);
legalRouter.get('/insurance/:id', validate(byId), c.getPolicy);
legalRouter.post('/insurance/:id/renew', validate({ ...byId, body: policyRenewSchema }), c.renewPolicy);

legalRouter.get('/calendar', validate({ query: calendarQuerySchema }), c.getCalendar);
legalRouter.get('/compliance', c.listFilings);
legalRouter.post('/compliance', validate({ body: complianceCreateSchema }), c.createFiling);
legalRouter.get('/compliance/:id', validate(byId), c.getFiling);
legalRouter.post('/compliance/:id/complete', validate({ ...byId, body: complianceCompleteSchema }), c.completeFiling);
legalRouter.post('/reminders/sync', c.syncReminders);

/** /api/documents: the document library. */
export const documentsRouter = Router();
documentsRouter.get('/', validate({ query: documentListQuerySchema }), c.listDocuments);
documentsRouter.get('/:id', validate(byId), c.getDocument);
