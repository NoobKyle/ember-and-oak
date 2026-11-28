import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import type { ValidationIssue } from '@ember/shared';
import { AppError } from '../utils/AppError';

type Location = ValidationIssue['location'];

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates and coerces req.body / req.query / req.params against Zod schemas.
 * On success the parsed values replace the originals, so controllers receive
 * typed, defaulted data. On failure every issue is collected into one 400.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const issues: ValidationIssue[] = [];
    const parsed: Partial<Record<Location, unknown>> = {};

    for (const location of ['params', 'query', 'body'] as const) {
      const schema = schemas[location];
      if (!schema) continue;
      const result = schema.safeParse(req[location] ?? {});
      if (result.success) {
        parsed[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.map(String).join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', issues));
    }

    if ('body' in parsed) req.body = parsed.body;
    if ('params' in parsed) req.params = parsed.params as typeof req.params;
    // Express 5 exposes req.query as a getter, so redefine it on the instance.
    if ('query' in parsed) {
      Object.defineProperty(req, 'query', { value: parsed.query, writable: true, configurable: true });
    }
    next();
  };
}
