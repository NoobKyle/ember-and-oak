import {
  Boxes,
  ChartColumn,
  ClipboardCheck,
  FileText,
  Landmark,
  LayoutDashboard,
  Scale,
  Settings,
  Truck,
  Users,
} from 'lucide-react';
import type { SectionConfig } from '@/types';

/** The ten application sections, in sidebar order. */
export const SECTIONS: SectionConfig[] = [
  {
    key: 'overview', label: 'Overview', path: '/', icon: LayoutDashboard,
    description: 'Executive dashboard: financial position, operations and the owner’s action list.',
    capabilities: [],
  },
  {
    key: 'finance', label: 'Finance', path: '/finance', icon: Landmark,
    description: 'General ledger, payables, receivables, loans, payroll and month-end close.',
    capabilities: [
      'Profit & loss, balance sheet and cash-flow statements by period',
      'Accounts payable aging and payment runs',
      'Catering invoices and receivables follow-up',
      'Loan amortization schedules and payment history',
      'Month-end close checklist and owner review sign-off',
    ],
  },
  {
    key: 'employees', label: 'Employees', path: '/employees', icon: Users,
    description: 'Directory, onboarding, payroll runs, schedules, timesheets, time off and HR documents.',
    capabilities: ['Employee profiles, history and lifecycle actions', 'Payroll runs posted to the general ledger', 'Weekly schedules, timesheets and overtime', 'Time-off approvals and HR documents'],
  },
  {
    key: 'vendors', label: 'Vendors & Procurement', path: '/vendors', icon: Truck,
    description: 'Vendors, purchase requests and orders, receiving, three-way invoice matching, payments and performance.',
    capabilities: ['Vendor profiles, contracts and catalogs', 'Purchase requests and purchase orders', 'Goods receipts and three-way matching', 'Vendor payments, performance and concentration'],
  },
  {
    key: 'inventory', label: 'Inventory & Assets', path: '/inventory', icon: Boxes,
    description: 'Stock at weighted-average cost, alerts and reordering, fixed assets, depreciation and maintenance.',
    capabilities: ['Perpetual stock with receipts, usage, write-offs, counts and transfers', 'Low-stock, expiry, usage and count alerts with one-click reorder', 'Fixed asset register with straight-line depreciation', 'Maintenance, repairs, inspections and warranty claims'],
  },
  {
    key: 'operations', label: 'Operations', path: '/operations', icon: ClipboardCheck,
    description: 'Checklists and logs, operational tasks, maintenance requests, incidents, SOPs and the daily management report.',
    capabilities: ['Opening, closing, cleaning and temperature checklists with sign-off', 'Assigned tasks with who-did-what tracking', 'Maintenance requests from report to close-out', 'Incident reports with corrective action', 'SOP library with revisions and approval'],
  },
  {
    key: 'legal', label: 'Legal & Compliance', path: '/legal', icon: Scale,
    description: 'Corporate records, permits and licenses, inspections, contracts, insurance and the compliance calendar.',
    capabilities: ['Compliance calendar with reminders', 'Corporate and regulatory records', 'Health and fire inspections', 'Contracts with notice deadlines', 'Insurance coverage and renewals'],
  },
  {
    key: 'documents', label: 'Documents', path: '/documents', icon: FileText,
    description: 'Contracts, permits, policies and records in one place, linked to what they support.',
    capabilities: ['Document library by category', 'Expiry tracking', 'Links to contracts, permits, policies and SOPs'],
  },
  {
    key: 'reports', label: 'Reports', path: '/reports', icon: ChartColumn,
    description: 'Financial statements and operating reports for any period.',
    capabilities: ['Monthly and year-to-date financial statements', 'Budget vs. actual', 'Exportable reports for the bookkeeper and lender', 'Custom date ranges'],
  },
  {
    key: 'settings', label: 'Company Settings', path: '/settings', icon: Settings,
    description: 'Company profile, departments, users and system status.',
    capabilities: [],
  },
];

export const sectionByKey = (key: string): SectionConfig => {
  const s = SECTIONS.find((x) => x.key === key);
  if (!s) throw new Error(`Unknown section ${key}`);
  return s;
};

/** The section that owns a pathname (longest matching prefix). */
export function sectionForPath(pathname: string): SectionConfig {
  if (pathname === '/') return SECTIONS[0]!;
  return SECTIONS.filter((s) => s.path !== '/' && (pathname === s.path || pathname.startsWith(`${s.path}/`)))[0] ?? SECTIONS[0]!;
}
