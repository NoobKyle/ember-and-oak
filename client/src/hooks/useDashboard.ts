import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { dashboardService } from '@/services/dashboardService';

export const dashboardKeys = {
  summary: (month?: string) => ['dashboard', 'summary', month ?? 'latest'] as const,
  trends: (months: number) => ['dashboard', 'trends', months] as const,
  breakdown: (month?: string) => ['dashboard', 'breakdown', month ?? 'latest'] as const,
  actionItems: ['dashboard', 'action-items'] as const,
  activity: ['dashboard', 'activity'] as const,
};

/** Keeps the previous period's data on screen while a new period loads (no skeleton flash). */
export function useDashboardSummary(month?: string) {
  return useQuery({
    queryKey: dashboardKeys.summary(month),
    queryFn: () => dashboardService.summary(month),
    placeholderData: keepPreviousData,
  });
}

export function useDashboardTrends(months = 12) {
  return useQuery({ queryKey: dashboardKeys.trends(months), queryFn: () => dashboardService.trends(months) });
}

export function useExpenseBreakdown(month?: string) {
  return useQuery({
    queryKey: dashboardKeys.breakdown(month),
    queryFn: () => dashboardService.expenseBreakdown(month),
    placeholderData: keepPreviousData,
  });
}

export function useActionItems() {
  return useQuery({ queryKey: dashboardKeys.actionItems, queryFn: dashboardService.actionItems });
}

export function useRecentActivity() {
  return useQuery({ queryKey: dashboardKeys.activity, queryFn: dashboardService.activity });
}
