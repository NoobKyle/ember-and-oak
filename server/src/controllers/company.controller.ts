import type { RequestHandler } from 'express';
import type { DepartmentListQuery } from '@ember/shared';
import * as companyService from '../services/company.service';
import { sendSuccess } from '../utils/response';

export const getCompany: RequestHandler = async (_req, res) => {
  sendSuccess(res, await companyService.getCompanyProfile());
};

export const getDepartments: RequestHandler = async (req, res) => {
  const query = req.query as DepartmentListQuery; // validated by middleware
  const departments = await companyService.listDepartments(query);
  sendSuccess(res, departments, 200, { count: departments.length });
};
