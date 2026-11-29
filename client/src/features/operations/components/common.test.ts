import { describe, expect, it } from 'vitest';
import { LEGAL_TABS, relDays } from '@/features/legal/components/common';
import { minuteLabel, OPERATIONS_TABS } from './common';

describe('operations and legal navigation', () => {
  it('has a tab for every operations page, maintenance included', () => {
    expect(OPERATIONS_TABS.map((t) => t.to)).toEqual(['/operations', '/operations/checklists', '/operations/tasks', '/operations/maintenance', '/operations/incidents', '/operations/sops', '/operations/daily-report']);
  });
  it('has a tab for every legal page', () => {
    expect(LEGAL_TABS.map((t) => t.to)).toEqual(['/legal', '/legal/calendar', '/legal/corporate', '/legal/regulatory', '/legal/inspections', '/legal/contracts', '/legal/insurance']);
  });
});

describe('formatting', () => {
  it('describes how far away a deadline is', () => {
    expect(relDays(0)).toBe('today');
    expect(relDays(1)).toBe('in 1 day');
    expect(relDays(34)).toBe('in 34 days');
    expect(relDays(-3)).toBe('3 days ago');
  });
  it('formats shift minutes as clock times', () => {
    expect(minuteLabel(330)).toBe('5:30 a.m.');
    expect(minuteLabel(720)).toBe('12:00 p.m.');
    expect(minuteLabel(1230)).toBe('8:30 p.m.');
  });
});
