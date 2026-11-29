import { Outlet } from 'react-router';
import { TabNav } from '@/components/ui/Navigation';

const TABS = [
  { to: '/finance', label: 'Overview', end: true },
  { to: '/finance/journal', label: 'Journal' },
  { to: '/finance/accounts', label: 'Chart of accounts' },
  { to: '/finance/payables', label: 'Payables' },
  { to: '/finance/receivables', label: 'Receivables' },
  { to: '/finance/reports', label: 'Statements' },
  { to: '/finance/budgets', label: 'Budgets' },
  { to: '/finance/banking', label: 'Banking' },
  { to: '/finance/periods', label: 'Periods' },
];

/** Finance module frame: sub-navigation plus the active page. */
export function FinanceLayout() {
  return (
    <>
      <div className="print:hidden"><TabNav items={TABS} label="Finance sections" /></div>
      <Outlet />
    </>
  );
}
