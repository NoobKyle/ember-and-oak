import { dashboardMonthQuerySchema, dashboardTrendsQuerySchema, idParamSchema, recordParamsSchema, searchQuerySchema } from '@ember/shared';
import type { RequestSchemas } from '../middleware/validate';

export const monthQuery: RequestSchemas = { query: dashboardMonthQuerySchema };
export const trendsQuery: RequestSchemas = { query: dashboardTrendsQuerySchema };
export const searchQuery: RequestSchemas = { query: searchQuerySchema };
export const recordParams: RequestSchemas = { params: recordParamsSchema };
export const idParams: RequestSchemas = { params: idParamSchema };
