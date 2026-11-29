import type { ExpenseGroupKey } from '@/types';

/**
 * Chart palette and chrome. Series colors are the categorical order validated
 * with the dataviz palette validator against the white chart surface
 * (worst adjacent CVD ΔE 13.1, normal-vision ΔE 25.6). Ochre is below 3:1
 * contrast, so every chart ships a legend and a table view.
 */
export const SERIES = {
  copper: '#b5652a',
  blue: '#2b6cb0',
  ochre: '#c28f1c',
  plum: '#94498d',
  green: '#3f8f4f',
} as const;

export const CHART = {
  surface: '#ffffff',
  grid: '#ece7df',
  axis: '#d6cec2',
  tick: '#7a6f66',
  ink: '#24201d',
  muted: '#6b6158',
  cursor: 'rgba(36, 32, 29, 0.05)',
  fontSize: 11,
} as const;

/** Expense groups as charted: depreciation and interest fold into "Other" (five series max). */
export const EXPENSE_SERIES = [
  { key: 'cogs', label: 'Cost of goods', color: SERIES.copper },
  { key: 'payroll', label: 'Payroll', color: SERIES.blue },
  { key: 'occupancy', label: 'Occupancy & utilities', color: SERIES.ochre },
  { key: 'operating', label: 'Operating', color: SERIES.plum },
  { key: 'other', label: 'Depreciation & interest', color: SERIES.green },
] as const;
export type ExpenseSeriesKey = (typeof EXPENSE_SERIES)[number]['key'];

export function toExpenseSeries(group: ExpenseGroupKey): ExpenseSeriesKey {
  return group === 'depreciation' || group === 'interest' ? 'other' : group;
}

export const axisProps = {
  tick: { fill: CHART.tick, fontSize: CHART.fontSize },
  tickLine: false,
  axisLine: { stroke: CHART.axis },
} as const;
