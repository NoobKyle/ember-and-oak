import { Router } from 'express';
import { companyRouter } from './company.routes';
import { healthRouter } from './health.routes';

/** Mounts every feature router under /api. Add new business modules here. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/company', companyRouter);
