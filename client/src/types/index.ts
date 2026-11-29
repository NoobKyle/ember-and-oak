import type { LucideIcon } from 'lucide-react';

export type {
  ActionCategory,
  ActionItem,
  ActionSeverity,
  ActivityItem,
  ApiErrorBody,
  ApiErrorCode,
  ApiSuccess,
  CompanyProfile,
  ComparedValue,
  CurrentUser,
  DashboardSummary,
  DashboardTrends,
  DepartmentListQuery,
  DepartmentSummary,
  ExpenseBreakdown,
  ExpenseCategory,
  ExpenseGroupKey,
  HealthResponse,
  NotificationItem,
  NotificationList,
  PeriodOption,
  RecordField,
  RecordPreview,
  RecordType,
  SearchHit,
  SearchResults,
  ServiceStatus,
  TrendPoint,
} from '@ember/shared';

/** A top-level application section shown in the sidebar. */
export interface SectionConfig {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
  /** What this module will do when it is built out. */
  capabilities: string[];
  /** Live data shown on the placeholder page (counts from the dashboard summary). */
  chunk?: string;
}
