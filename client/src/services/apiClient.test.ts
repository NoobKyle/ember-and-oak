import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, apiClient, buildUrl } from './apiClient';

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('buildUrl', () => {
  it('prefixes /api and drops empty query values', () => {
    expect(buildUrl('/company/departments', { status: 'ACTIVE', q: '', page: undefined })).toBe(
      '/api/company/departments?status=ACTIVE',
    );
    expect(buildUrl('/health')).toBe('/api/health');
  });
});

describe('apiClient', () => {
  it('unwraps the data envelope', async () => {
    mockFetch(200, { data: { name: 'Ember & Oak' } });
    await expect(apiClient.get('/company')).resolves.toEqual({ name: 'Ember & Oak' });
  });

  it('returns the full envelope when raw is set', async () => {
    mockFetch(200, { data: [], meta: { count: 0 } });
    await expect(apiClient.get('/company/departments', { raw: true })).resolves.toEqual({
      data: [],
      meta: { count: 0 },
    });
  });

  it('throws ApiRequestError with the server error code', async () => {
    mockFetch(400, { error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: [] } });
    const err = await apiClient.get('/company/departments').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('throws NETWORK_ERROR when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(apiClient.get('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});
