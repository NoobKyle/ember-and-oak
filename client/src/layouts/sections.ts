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
    description: 'Staff directory, compensation, payroll history and performance reviews.',
    capabilities: ['Employee profiles and pay history', 'Payroll runs and labor cost by department', 'Review schedule and notes', 'Certifications and food-handler cards'],
  },
  {
    key: 'vendors', label: 'Vendors & Procurement', path: '/vendors', icon: Truck,
    description: 'Supplier directory, contracts, purchasing and vendor bills.',
    capabilities: ['Vendor profiles, terms and contract renewals', 'Purchase history and price changes', 'Bill entry and approval', 'Supplier spend analysis'],
  },
  {
    key: 'inventory', label: 'Inventory & Assets', path: '/inventory', icon: Boxes,
    description: 'Stock levels, cost of goods, fixed assets and maintenance.',
    capabilities: ['Inventory counts and COGS by category', 'Fixed asset register with depreciation', 'Maintenance schedule and repair history', 'Warranty tracking'],
  },
  {
    key: 'operations', label: 'Operations', path: '/operations', icon: ClipboardCheck,
    description: 'Daily sales, staffing coverage, opening and closing checklists.',
    capabilities: ['Daily sales and ticket trends', 'Weekday and seasonal patterns', 'Shift coverage vs. sales', 'Store checklists and temperature logs'],
  },
  {
    key: 'legal', label: 'Legal & Compliance', path: '/legal', icon: Scale,
    description: 'Tax filings, permits, licenses, insurance and regulatory deadlines.',
    capabilities: ['Compliance calendar with reminders', 'Tax filing history', 'Permits, licenses and certificates', 'Insurance policies and renewals'],
  },
  {
    key: 'documents', label: 'Documents', path: '/documents', icon: FileText,
    description: 'Contracts, permits, policies and records in one place.',
    capabilities: ['Document library by category', 'Expiry tracking', 'Links to vendors, employees and assets', 'Upload and versioning'],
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
