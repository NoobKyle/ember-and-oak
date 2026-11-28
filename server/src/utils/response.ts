import type { Response } from 'express';
import type { ApiErrorBody, ApiErrorCode, ApiSuccess } from '@ember/shared';

export function sendSuccess<T>(res: Response, data: T, status = 200, meta?: ApiSuccess<T>['meta']) {
  const body: ApiSuccess<T> = meta ? { data, meta } : { data };
  return res.status(status).json(body);
}

export function sendError(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
) {
  const body: ApiErrorBody = { error: { code, message, ...(details !== undefined && { details }) } };
  return res.status(status).json(body);
}
