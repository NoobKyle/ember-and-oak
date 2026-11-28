import type { HealthResponse } from '@ember/shared';
import { APP_VERSION, env } from '../config/env';
import { prisma } from '../database/client';

async function checkDatabase(): Promise<HealthResponse['database']> {
  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'up', latencyMs: Math.round((performance.now() - start) * 100) / 100 };
  } catch {
    return { status: 'down', latencyMs: null };
  }
}

export async function getHealth(): Promise<HealthResponse> {
  const database = await checkDatabase();
  return {
    status: database.status === 'up' ? 'ok' : 'degraded',
    version: APP_VERSION,
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  };
}
