import type { RequestHandler } from 'express';
import { getHealth } from '../services/health.service';
import { sendSuccess } from '../utils/response';

export const healthCheck: RequestHandler = async (_req, res) => {
  const health = await getHealth();
  sendSuccess(res, health, health.status === 'ok' ? 200 : 503);
};
