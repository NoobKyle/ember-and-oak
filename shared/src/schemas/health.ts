import { z } from 'zod';

export const serviceStatusSchema = z.enum(['up', 'down']);

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  environment: z.string(),
  uptimeSeconds: z.number(),
  timestamp: z.string(),
  database: z.object({
    status: serviceStatusSchema,
    latencyMs: z.number().nullable(),
  }),
});

export type ServiceStatus = z.infer<typeof serviceStatusSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
