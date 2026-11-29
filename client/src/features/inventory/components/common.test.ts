import { describe, expect, it } from 'vitest';
import { categoryLabel, entryLabel, INVENTORY_TABS, qty, unitCost } from './common';

describe('inventory formatting', () => {
  it('shows sub-cent unit costs for cups and lids, cents for everything else', () => {
    expect(unitCost(7.8)).toBe('$0.078');
    expect(unitCost(1250)).toBe('$12.50');
  });
  it('formats quantities and entry numbers', () => {
    expect(qty(18000)).toBe('18,000');
    expect(entryLabel(1918)).toBe('JE-01918');
  });
  it('labels categories, marking cleaning as expensed', () => {
    expect(categoryLabel('CLEANING')).toMatch(/expensed/);
    expect(categoryLabel('SOMETHING_NEW')).toBe('Something new');
  });
  it('has a tab for every page in the section', () => {
    expect(INVENTORY_TABS.map((t) => t.to)).toEqual(['/inventory', '/inventory/items', '/inventory/transactions', '/inventory/alerts', '/inventory/valuation', '/inventory/assets', '/inventory/depreciation']); // maintenance moved to Operations
  });
});
