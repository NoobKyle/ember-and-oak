import { z } from 'zod';

// ── Search ────────────────────────────────────────────────────────────────

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters').max(80),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const SEARCH_GROUPS = ['employees', 'vendors', 'assets', 'inventory', 'orders', 'bills', 'invoices', 'compliance', 'documents', 'sops', 'incidents', 'contracts', 'legal'] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export interface SearchHit {
  id: string;
  group: SearchGroup;
  title: string;
  subtitle: string;
  link: string;
}

export interface SearchResults {
  query: string;
  total: number;
  groups: Array<{ group: SearchGroup; label: string; hits: SearchHit[] }>;
}

// ── Record previews ───────────────────────────────────────────────────────

export const RECORD_TYPES = [
  'bill',
  'invoice',
  'loan',
  'period',
  'employee',
  'vendor',
  'asset',
  'maintenance',
  'compliance',
  'document',
] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export const recordParamsSchema = z.object({
  type: z.enum(RECORD_TYPES),
  id: z.string().min(1),
});

export type RecordFieldKind = 'text' | 'money' | 'date' | 'number' | 'status';

export interface RecordField {
  label: string;
  value: string | number | null;
  kind: RecordFieldKind;
  href?: string;
}

export interface RecordPreview {
  type: RecordType;
  id: string;
  title: string;
  subtitle: string;
  status: string | null;
  fields: RecordField[];
  related: Array<{ label: string; href: string }>;
}

// ── Notifications & current user ──────────────────────────────────────────

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationList {
  unread: number;
  items: NotificationItem[];
}

export interface CurrentUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  jobTitle: string | null;
  businessDate: string;
}
