import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/database/client';

const app = createApp();

afterAll(() => prisma.$disconnect());

describe('GET /api/company', () => {
  it('returns the seeded company profile from the database', async () => {
    const res = await request(app).get('/api/company');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Ember & Oak Coffee Co.',
      city: 'Dallas',
      state: 'TX',
      timezone: 'America/Chicago',
    });
    // Only ACTIVE employees are counted (seed has one on leave, one terminated).
    expect(res.body.data.counts).toEqual({ departments: 4, employees: 9, vendors: 6 });
    expect(res.body.data).not.toHaveProperty('ein');
  });
});

describe('GET /api/company/departments', () => {
  it('lists departments with managers and active headcount', async () => {
    const res = await request(app).get('/api/company/departments').query({ status: 'ACTIVE' });

    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ count: 4 });
    const bar = res.body.data.find((d: { code: string }) => d.code === 'BAR');
    expect(bar.manager).toMatchObject({ firstName: 'Jordan', lastName: 'Whitaker' });
    expect(bar.employeeCount).toBe(3);
  });
});
