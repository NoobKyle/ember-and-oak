import { z } from 'zod';
import type { ExpenseGroupKey } from '../constants/accounting';

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');

export const dashboardMonthQuerySchema = z.object({ month: monthString.optional() });
export type DashboardMonthQuery = z.infer<typeof dashboardMonthQuerySchema>;

export const dashboardTrendsQuerySchema = z.object({
  months: z.coerce.number().int().min(3).max(24).default(12),
});
export type DashboardTrendsQuery = z.infer<typeof dashboardTrendsQuerySchema>;

export interface PeriodOption {
  month: string; // YYYY-MM
  label: string; // "October 2026"
  status: 'OPEN' | 'CLOSED' | 'REVIEWED';
  closed: boolean;
}

/** A metric for the selected period plus the same metric one month earlier. */
export interface ComparedValue {
  value: number;
  prior: number | null;
}

export interface DashboardSummary {
  businessDate: string; // books are complete through this date
  period: PeriodOption;
  periods: PeriodOption[];
  /** Balance-sheet figures are as of this date (period end, or business date for an open period). */
  balancesAsOf: string;
  financial: {
    revenue: ComparedValue;
    expenses: ComparedValue;
    operatingIncome: ComparedValue;
    payroll: ComparedValue;
    cash: ComparedValue;
    accountsPayable: ComparedValue;
    accountsReceivable: ComparedValue;
    overduePayables: { count: number; amountCents: number };
    overdueReceivables: { count: number; amountCents: number };
  };
  operations: {
    activeEmployees: number;
    activeVendors: number;
    assets: { count: number; costCents: number };
    maintenance: { open: number; overdue: number };
    compliance: { dueWithin60Days: number; overdue: number; nextDue: { title: string; dueDate: string } | null };
  };
}

export interface TrendPoint {
  month: string;
  label: string; // "Oct"
  closed: boolean;
  revenue: number;
  expenses: Record<ExpenseGroupKey, number>;
  totalExpenses: number;
  operatingIncome: number;
  netIncome: number;
  cashIn: number;
  cashOut: number;
  endingCash: number;
}

export interface DashboardTrends {
  points: TrendPoint[];
}

export interface ExpenseCategory {
  code: string;
  name: string;
  group: ExpenseGroupKey;
  amountCents: number;
}

export interface ExpenseBreakdown {
  month: string;
  closed: boolean;
  totalCents: number;
  categories: ExpenseCategory[];
}

export const ACTION_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type ActionSeverity = (typeof ACTION_SEVERITIES)[number];

export const ACTION_CATEGORIES = ['payables', 'receivables', 'contracts', 'compliance', 'maintenance', 'people', 'finance', 'procurement', 'inventory', 'operations'] as const;
export type ActionCategory = (typeof ACTION_CATEGORIES)[number];

export interface ActionItem {
  id: string;
  severity: ActionSeverity;
  category: ActionCategory;
  title: string;
  detail: string;
  dueDate: string | null;
  /** Negative = overdue by N days. */
  daysUntilDue: number | null;
  amountCents: number | null;
  link: string;
}

export interface ActivityItem {
  id: string;
  date: string;
  type: string;
  title: string;
  description: string;
  amountCents: number | null;
}
