import {
  Activity,
  Boxes,
  CalendarClock,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Receipt,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import type { NavSection } from '@/types';

/**
 * Sidebar structure. Items without `to` are planned modules that render as
 * "Soon" until their routes exist.
 */
export const navigation: NavSection[] = [
  {
    title: 'Overview',
    items: [{ label: 'Dashboard', icon: LayoutDashboard, to: '/' }],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Employees', icon: Users },
      { label: 'Scheduling', icon: CalendarClock },
      { label: 'Inventory', icon: Boxes },
      { label: 'Vendors', icon: Truck },
      { label: 'Purchasing', icon: ClipboardList },
    ],
  },
  {
    title: 'Finance',
    items: [
      { label: 'Sales', icon: Receipt },
      { label: 'Expenses', icon: Wallet },
    ],
  },
  {
    title: 'Admin',
    items: [
      { label: 'Documents', icon: FileText },
      { label: 'System Status', icon: Activity, to: '/system' },
    ],
  },
];
