import { Router } from 'express';
import * as c from '../controllers/navigation.controller';
import { validate } from '../middleware/validate';
import { idParams, recordParams, searchQuery } from '../validators/dashboard.validators';

export const searchRouter = Router();
searchRouter.get('/', validate(searchQuery), c.searchAll);

export const recordsRouter = Router();
recordsRouter.get('/:type/:id', validate(recordParams), c.recordPreview);

export const meRouter = Router();
meRouter.get('/', c.me);

export const notificationsRouter = Router();
notificationsRouter.get('/', c.notifications);
notificationsRouter.post('/read-all', c.markAllRead);
notificationsRouter.patch('/:id/read', validate(idParams), c.markRead);
