import { ACTION_SEVERITIES, type ActionCategory, type ActionItem, type ActionSeverity } from '@ember/shared';

export const SEVERITY_META: Record<ActionSeverity, { label: string; tone: 'critical' | 'serious' | 'warning' | 'neutral' }> = {
  critical: { label: 'Critical', tone: 'critical' },
  high: { label: 'High', tone: 'serious' },
  medium: { label: 'Medium', tone: 'warning' },
  low: { label: 'Low', tone: 'neutral' },
};

export const CATEGORY_LABELS: Record<ActionCategory, string> = {
  payables: 'Payables',
  receivables: 'Receivables',
  contracts: 'Contracts',
  compliance: 'Compliance',
  maintenance: 'Maintenance',
  people: 'People',
  finance: 'Finance',
  procurement: 'Procurement',
  inventory: 'Inventory',
  operations: 'Operations',
};

/** Count of items per severity, in severity order (zero counts included). */
export function countBySeverity(items: ActionItem[]): Array<{ severity: ActionSeverity; count: number }> {
  return ACTION_SEVERITIES.map((severity) => ({ severity, count: items.filter((i) => i.severity === severity).length }));
}

export type ActionFilter = 'all' | 'urgent' | ActionCategory;

/** "urgent" = critical + high. */
export function filterActionItems(items: ActionItem[], filter: ActionFilter): ActionItem[] {
  if (filter === 'all') return items;
  if (filter === 'urgent') return items.filter((i) => i.severity === 'critical' || i.severity === 'high');
  return items.filter((i) => i.category === filter);
}
