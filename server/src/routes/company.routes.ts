import { Router } from 'express';
import { getCompany, getDepartments } from '../controllers/company.controller';
import { validate } from '../middleware/validate';
import { listDepartmentsSchemas } from '../validators/company.validators';

export const companyRouter = Router();

companyRouter.get('/', getCompany);
companyRouter.get('/departments', validate(listDepartmentsSchemas), getDepartments);
