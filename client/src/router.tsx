import { createBrowserRouter, type RouteObject } from 'react-router';
import { FinanceLayout } from '@/features/finance/FinanceLayout';
import { AppLayout } from '@/layouts/AppLayout';
import { ReportsLandingPage } from '@/pages/ReportsLandingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RecordPage } from '@/pages/RecordPage';
import { SectionPage } from '@/pages/SectionPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SystemStatusPage } from '@/pages/SystemStatusPage';
import type { RecordType } from '@/types';

/** Record routes resolve through /api/records until each module has full detail pages. */
const record = (path: string, type: RecordType, sectionKey: string, collection: string): RouteObject => ({
  path,
  element: <RecordPage key={type} type={type} sectionKey={sectionKey} collection={collection} />,
});

/** Finance pages load on demand so the dashboard bundle stays small. */
const page = (load: () => Promise<Record<string, React.ComponentType>>, name: string) => ({
  lazy: async () => ({ Component: (await load())[name] }),
});
const fin = {
  overview: () => import('@/features/finance/pages/OverviewPage'),
  journal: () => import('@/features/finance/pages/JournalListPage'),
  entry: () => import('@/features/finance/pages/JournalEntryPage'),
  accounts: () => import('@/features/finance/pages/AccountsPage'),
  payables: () => import('@/features/finance/pages/PayablesPage'),
  bill: () => import('@/features/finance/pages/BillPage'),
  receivables: () => import('@/features/finance/pages/ReceivablesPage'),
  invoice: () => import('@/features/finance/pages/InvoicePage'),
  reports: () => import('@/features/finance/reports/ReportsPage'),
  budgets: () => import('@/features/finance/pages/BudgetsPage'),
  budget: () => import('@/features/finance/pages/BudgetPage'),
  banking: () => import('@/features/finance/pages/BankingPage'),
  reconciliation: () => import('@/features/finance/pages/ReconciliationPage'),
  periods: () => import('@/features/finance/pages/PeriodsPage'),
};

const section = (path: string, key: string): RouteObject => ({ path, element: <SectionPage key={key} sectionKey={key} /> });

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },

      {
        path: 'finance',
        element: <FinanceLayout />,
        children: [
          { index: true, ...page(fin.overview, 'FinanceOverviewPage') },
          { path: 'journal', ...page(fin.journal, 'JournalListPage') },
          { path: 'journal/new', ...page(fin.entry, 'JournalEntryPage') },
          { path: 'journal/:id', ...page(fin.entry, 'JournalEntryPage') },
          { path: 'accounts', ...page(fin.accounts, 'AccountsPage') },
          { path: 'payables', ...page(fin.payables, 'PayablesPage') },
          { path: 'payables/:id', ...page(fin.bill, 'BillPage') },
          { path: 'receivables', ...page(fin.receivables, 'ReceivablesPage') },
          { path: 'receivables/:id', ...page(fin.invoice, 'InvoicePage') },
          { path: 'reports', ...page(fin.reports, 'ReportsPage') },
          { path: 'reports/:report', ...page(fin.reports, 'ReportsPage') },
          { path: 'budgets', ...page(fin.budgets, 'BudgetsPage') },
          { path: 'budgets/:id', ...page(fin.budget, 'BudgetPage') },
          { path: 'banking', ...page(fin.banking, 'BankingPage') },
          { path: 'banking/reconciliations/:id', ...page(fin.reconciliation, 'ReconciliationPage') },
          { path: 'periods', ...page(fin.periods, 'PeriodsPage') },
          { path: 'periods/:id', ...page(fin.periods, 'PeriodPage') },
          record('loans/:id', 'loan', 'finance', 'Loans'),
        ],
      },

      section('employees', 'employees'),
      record('employees/:id', 'employee', 'employees', 'Directory'),

      section('vendors', 'vendors'),
      record('vendors/:id', 'vendor', 'vendors', 'Vendor directory'),

      section('inventory', 'inventory'),
      record('inventory/assets/:id', 'asset', 'inventory', 'Assets'),
      record('inventory/maintenance/:id', 'maintenance', 'inventory', 'Maintenance'),

      section('operations', 'operations'),

      section('legal', 'legal'),
      record('legal/compliance/:id', 'compliance', 'legal', 'Compliance calendar'),

      section('documents', 'documents'),
      record('documents/:id', 'document', 'documents', 'Library'),

      { path: 'reports', element: <ReportsLandingPage /> },

      { path: 'settings', element: <SettingsPage /> },
      { path: 'settings/system', element: <SystemStatusPage /> },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
