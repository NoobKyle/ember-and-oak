import { Router } from 'express';
import * as c from '../controllers/dashboard.controller';
import { validate } from '../middleware/validate';
import { monthQuery, trendsQuery } from '../validators/dashboard.validators';

export const dashboardRouter = Router();

dashboardRouter.get('/summary', validate(monthQuery), c.summary);
dashboardRouter.get('/trends', validate(trendsQuery), c.trends);
dashboardRouter.get('/expense-breakdown', validate(monthQuery), c.expenseBreakdown);
dashboardRouter.get('/action-items', c.actionItems);
dashboardRouter.get('/activity', c.activity);
