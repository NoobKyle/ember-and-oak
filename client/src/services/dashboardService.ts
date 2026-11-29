import type {
  ActionItem,
  ActivityItem,
  DashboardSummary,
  DashboardTrends,
  ExpenseBreakdown,
} from '@/types';
import { apiClient } from './apiClient';

export const dashboardService = {
  summary: (month?: string) => apiClient.get<DashboardSummary>('/dashboard/summary', { query: { month } }),
  trends: (months = 12) => apiClient.get<DashboardTrends>('/dashboard/trends', { query: { months } }),
  expenseBreakdown: (month?: string) => apiClient.get<ExpenseBreakdown>('/dashboard/expense-breakdown', { query: { month } }),
  actionItems: () => apiClient.get<ActionItem[]>('/dashboard/action-items'),
  activity: () => apiClient.get<ActivityItem[]>('/dashboard/activity'),
};
