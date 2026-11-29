import { Router } from 'express';
import { companyRouter } from './company.routes';
import { dashboardRouter } from './dashboard.routes';
import { financeRouter } from './finance.routes';
import { healthRouter } from './health.routes';
import { hrRouter } from './hr.routes';
import { procurementRouter } from './procurement.routes';
import { assetsRouter, inventoryRouter } from './inventory.routes';
import { documentsRouter, legalRouter, operationsRouter } from './operations.routes';
import { meRouter, notificationsRouter, recordsRouter, searchRouter } from './navigation.routes';

/** Mounts every feature router under /api. Add new business modules here. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/company', companyRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/finance', financeRouter);
apiRouter.use('/hr', hrRouter);
apiRouter.use('/procurement', procurementRouter);
apiRouter.use('/inventory', inventoryRouter);
apiRouter.use('/assets', assetsRouter);
apiRouter.use('/operations', operationsRouter);
apiRouter.use('/legal', legalRouter);
apiRouter.use('/documents', documentsRouter);
apiRouter.use('/search', searchRouter);
apiRouter.use('/records', recordsRouter);
apiRouter.use('/me', meRouter);
apiRouter.use('/notifications', notificationsRouter);
