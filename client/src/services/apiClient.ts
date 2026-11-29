import type { ApiErrorBody, ApiErrorCode, ApiSuccess } from '@/types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode | 'NETWORK_ERROR',
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

type QueryValue = string | number | boolean | undefined | null;

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Return the full envelope (data + meta) instead of just data. */
  raw?: boolean;
  /** Non-2xx statuses whose `data` envelope should be returned, not thrown (e.g. 503 from /health). */
  acceptStatus?: number[];
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${BASE_URL}/api${path}${qs ? `?${qs}` : ''}`;
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { query, body, raw, acceptStatus, headers, ...init } = options;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...init,
      method,
      headers: { Accept: 'application/json', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Unable to reach the server');
  }

  if (response.status === 204) return undefined as T;
  const payload = (await response.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;

  const accepted = response.ok || acceptStatus?.includes(response.status);
  if (!accepted || !payload || 'error' in payload) {
    const err = payload && 'error' in payload ? payload.error : undefined;
    throw new ApiRequestError(
      response.status,
      err?.code ?? 'INTERNAL_ERROR',
      err?.message ?? `Request failed with status ${response.status}`,
      err?.details,
    );
  }

  return (raw ? payload : payload.data) as T;
}

export const apiClient = {
  request: <T>(method: string, path: string, options?: RequestOptions) => request<T>(method, path, options),
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('POST', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PATCH', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PUT', path, { ...options, body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),
};
