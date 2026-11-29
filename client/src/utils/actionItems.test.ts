import type { ActionItem } from '@ember/shared';
import { describe, expect, it } from 'vitest';
import { countBySeverity, filterActionItems } from './actionItems';

const item = (over: Partial<ActionItem>): ActionItem => ({
  id: Math.random().toString(36), severity: 'low', category: 'finance', title: 't', detail: '',
  dueDate: null, daysUntilDue: null, amountCents: null, link: '/', ...over,
});

const items = [
  item({ severity: 'critical', category: 'payables' }),
  item({ severity: 'high', category: 'maintenance' }),
  item({ severity: 'high', category: 'payables' }),
  item({ severity: 'medium', category: 'people' }),
];

describe('action item helpers', () => {
  it('counts by severity in fixed order, including zeros', () => {
    expect(countBySeverity(items)).toEqual([
      { severity: 'critical', count: 1 },
      { severity: 'high', count: 2 },
      { severity: 'medium', count: 1 },
      { severity: 'low', count: 0 },
    ]);
  });

  it('filters urgent and by category', () => {
    expect(filterActionItems(items, 'urgent')).toHaveLength(3);
    expect(filterActionItems(items, 'payables')).toHaveLength(2);
    expect(filterActionItems(items, 'all')).toHaveLength(4);
  });
});
