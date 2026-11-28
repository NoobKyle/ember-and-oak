import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { healthResponseSchema } from '@ember/shared';
import { createApp } from '../src/app';
import { prisma } from '../src/database/client';

const app = createApp();

afterAll(() => prisma.$disconnect());

describe('GET /api/health', () => {
  it('reports ok with the database up', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    const health = healthResponseSchema.parse(res.body.data);
    expect(health.status).toBe('ok');
    expect(health.environment).toBe('test');
    expect(health.database.status).toBe('up');
    expect(health.database.latencyMs).toBeTypeOf('number');
  });

  it('reports degraded with 503 when the database is unreachable', async () => {
    const spy = vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('connection lost'));

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database).toEqual({ status: 'down', latencyMs: null });
    spy.mockRestore();
  });
});
