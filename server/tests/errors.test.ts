import express from 'express';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { prisma } from '../src/database/client';
import { errorHandler } from '../src/middleware/errorHandler';
import { validate } from '../src/middleware/validate';
import { AppError } from '../src/utils/AppError';

afterAll(() => prisma.$disconnect());

describe('request validation', () => {
  it('rejects an invalid query with a 400 VALIDATION_ERROR envelope', async () => {
    const res = await request(createApp()).get('/api/company/departments').query({ status: 'BOGUS' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      expect.objectContaining({ location: 'query', path: 'status' }),
    ]);
  });

  it('coerces and defaults values, and collects issues across locations', async () => {
    const app = express();
    app.use(express.json());
    app.post(
      '/items/:id',
      validate({
        params: z.object({ id: z.string().regex(/^\d+$/) }),
        query: z.object({ page: z.coerce.number().int().default(1) }),
        body: z.object({ name: z.string().min(1) }),
      }),
      (req, res) => {
        res.json({ query: req.query, body: req.body });
      },
    );
    app.use(errorHandler);

    const ok = await request(app).post('/items/42?page=3').send({ name: 'Cold brew' });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ query: { page: 3 }, body: { name: 'Cold brew' } });

    const bad = await request(app).post('/items/abc').send({ name: '' });
    expect(bad.status).toBe(400);
    const locations = bad.body.error.details.map((d: { location: string }) => d.location);
    expect(locations).toEqual(['params', 'body']);
  });
});

describe('error handling', () => {
  function appThatThrows(err: unknown) {
    const app = express();
    app.use(express.json());
    app.get('/boom', () => {
      throw err;
    });
    app.post('/json', (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);
    return app;
  }

  it('returns 404 NOT_FOUND for unknown routes', async () => {
    const res = await request(createApp()).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('maps AppError to its status and code', async () => {
    const res = await request(appThatThrows(AppError.conflict('Duplicate vendor'))).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Duplicate vendor' } });
  });

  it('maps Prisma P2025 to 404 and P2002 to 409', async () => {
    const make = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('prisma error', { code, clientVersion: 'test' });

    const notFound = await request(appThatThrows(make('P2025'))).get('/boom');
    expect(notFound.status).toBe(404);

    const conflict = await request(appThatThrows(make('P2002'))).get('/boom');
    expect(conflict.status).toBe(409);
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const res = await request(appThatThrows(null))
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('hides unexpected errors behind a 500 INTERNAL_ERROR', async () => {
    const res = await request(appThatThrows(new Error('kaboom'))).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.message).toBe('An unexpected error occurred');
  });
});
