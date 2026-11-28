import type { LucideIcon } from 'lucide-react';

export type {
  ApiErrorBody,
  ApiErrorCode,
  ApiSuccess,
  CompanyProfile,
  DepartmentListQuery,
  DepartmentSummary,
  HealthResponse,
  ServiceStatus,
} from '@ember/shared';

/** A sidebar navigation entry. Entries without `to` are upcoming modules. */
export interface NavItemConfig {
  label: string;
  icon: LucideIcon;
  to?: string;
}

export interface NavSection {
  title: string;
  items: NavItemConfig[];
}
