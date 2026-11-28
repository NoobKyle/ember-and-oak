import { departmentListQuerySchema } from '@ember/shared';
import type { RequestSchemas } from '../middleware/validate';

export const listDepartmentsSchemas: RequestSchemas = {
  query: departmentListQuerySchema,
};
