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
      legalName: 'Ember & Oak Coffee Co., LLC',
      city: 'Dallas',
      state: 'TX',
      timezone: 'America/Chicago',
      industry: 'Food and Beverage / Hospitality',
      entityType: 'LLC',
      ownership: 'SINGLE_MEMBER',
      accountingMethod: 'ACCRUAL',
      formedOn: '2025-01-14',
      openedOn: '2025-06-07',
      logoUrl: '/logo.svg',
    });
    // Counts only ACTIVE records; the general contractor is inactive.
    expect(res.body.data.counts).toEqual({ departments: 3, employees: 8, vendors: 16 });
    expect(res.body.data).not.toHaveProperty('ein');
  });
});

describe('GET /api/company/departments', () => {
  it('lists departments with managers and active headcount', async () => {
    const res = await request(app).get('/api/company/departments').query({ status: 'ACTIVE' });

    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ count: 3 });
    const bar = res.body.data.find((d: { code: string }) => d.code === 'BAR');
    expect(bar.manager).toMatchObject({ firstName: 'Kwame', lastName: 'Mensah' });
    expect(bar.employeeCount).toBe(5); // supervisor, three baristas, weekend barista
  });
});
