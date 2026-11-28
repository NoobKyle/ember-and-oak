import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { isProduction } from '../config/env';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { sendError } from '../utils/response';

/** Converts any thrown error into the standard API error envelope. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return sendError(res, 404, 'NOT_FOUND', 'Record not found');
    if (err.code === 'P2002') {
      return sendError(res, 409, 'CONFLICT', 'A record with these values already exists', {
        target: err.meta?.target,
      });
    }
    if (err.code === 'P2003') return sendError(res, 409, 'CONFLICT', 'Related record constraint failed');
  }

  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    return sendError(res, 400, 'BAD_REQUEST', 'Malformed JSON in request body');
  }

  logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, err);
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred',
    isProduction ? undefined : { message: err instanceof Error ? err.message : String(err) },
  );
};
