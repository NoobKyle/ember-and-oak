import type { HealthResponse } from '@/types';
import { apiClient } from './apiClient';

export const healthService = {
  /** The server answers 503 with a full health body when the database is down. */
  getHealth: () => apiClient.get<HealthResponse>('/health', { acceptStatus: [503] }),
};
