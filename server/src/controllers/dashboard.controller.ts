import type { RequestHandler } from 'express';
import type { DashboardMonthQuery, DashboardTrendsQuery } from '@ember/shared';
import { getActionItems } from '../services/actionItems.service';
import * as dashboard from '../services/dashboard.service';
import { sendSuccess } from '../utils/response';

export const summary: RequestHandler = async (req, res) => {
  const { month } = req.query as DashboardMonthQuery;
  sendSuccess(res, await dashboard.getSummary(month));
};

export const trends: RequestHandler = async (req, res) => {
  const { months } = req.query as unknown as DashboardTrendsQuery;
  sendSuccess(res, await dashboard.getTrends(months));
};

export const expenseBreakdown: RequestHandler = async (req, res) => {
  const { month } = req.query as DashboardMonthQuery;
  sendSuccess(res, await dashboard.getExpenseBreakdown(month));
};

export const actionItems: RequestHandler = async (_req, res) => {
  const items = await getActionItems();
  sendSuccess(res, items, 200, { count: items.length });
};

export const activity: RequestHandler = async (_req, res) => {
  sendSuccess(res, await dashboard.getRecentActivity());
};
