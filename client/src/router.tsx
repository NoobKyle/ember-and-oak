import { createBrowserRouter, Navigate, useParams, type RouteObject } from 'react-router';
import { FinanceLayout } from '@/features/finance/FinanceLayout';
import { HrLayout } from '@/features/hr/HrLayout';
import { InventoryLayout } from '@/features/inventory/InventoryLayout';
import { LegalLayout } from '@/features/legal/LegalLayout';
import { OperationsLayout } from '@/features/operations/OperationsLayout';
import { ProcurementLayout } from '@/features/procurement/ProcurementLayout';
import { AppLayout } from '@/layouts/AppLayout';
import { ReportsLandingPage } from '@/pages/ReportsLandingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RecordPage } from '@/pages/RecordPage';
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

const hr = {
  overview: () => import('@/features/hr/pages/HrOverviewPage'),
  directory: () => import('@/features/hr/pages/DirectoryPage'),
  create: () => import('@/features/hr/pages/NewEmployeePage'),
  profile: () => import('@/features/hr/pages/EmployeeProfilePage'),
  onboarding: () => import('@/features/hr/pages/OnboardingPage'),
  payroll: () => import('@/features/hr/pages/PayrollPages'),
  schedule: () => import('@/features/hr/pages/SchedulePage'),
  timesheets: () => import('@/features/hr/pages/TimesheetsPage'),
  docs: () => import('@/features/hr/pages/TimeOffAndDocuments'),
};

const proc = {
  overview: () => import('@/features/procurement/pages/ProcurementOverviewPage'),
  vendors: () => import('@/features/procurement/pages/VendorsPage'),
  vendor: () => import('@/features/procurement/pages/VendorProfilePage'),
  requests: () => import('@/features/procurement/pages/RequestsPage'),
  orders: () => import('@/features/procurement/pages/OrderPages'),
  invoices: () => import('@/features/procurement/pages/InvoicePages'),
  money: () => import('@/features/procurement/pages/PaymentsPerformance'),
};

const inv = {
  overview: () => import('@/features/inventory/pages/InventoryOverviewPage'),
  stock: () => import('@/features/inventory/pages/StockPages'),
  alerts: () => import('@/features/inventory/pages/AlertsPage'),
  valuation: () => import('@/features/inventory/pages/ValuationPage'),
  assets: () => import('@/features/inventory/pages/AssetPages'),
};

const ops = {
  overview: () => import('@/features/operations/pages/OperationsOverviewPage'),
  checklists: () => import('@/features/operations/pages/ChecklistPages'),
  tasks: () => import('@/features/operations/pages/TasksPage'),
  maintenance: () => import('@/features/operations/pages/MaintenancePages'),
  incidents: () => import('@/features/operations/pages/IncidentPages'),
  sops: () => import('@/features/operations/pages/SopPages'),
  daily: () => import('@/features/operations/pages/DailyReportPage'),
};

const legal = {
  overview: () => import('@/features/legal/pages/LegalOverviewPage'),
  calendar: () => import('@/features/legal/pages/CalendarPages'),
  records: () => import('@/features/legal/pages/RecordPages'),
  contracts: () => import('@/features/legal/pages/ContractPages'),
};

const docs = () => import('@/features/documents/pages/DocumentPages');

/** Maintenance moved from Inventory to Operations in chunk 8; old links keep working. */
function LegacyMaintenanceRedirect() {
  const { id } = useParams();
  return <Navigate replace to={id ? `/operations/maintenance/${id}` : '/operations/maintenance'} />;
}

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

      {
        path: 'employees',
        element: <HrLayout />,
        children: [
          { index: true, ...page(hr.overview, 'HrOverviewPage') },
          { path: 'directory', ...page(hr.directory, 'DirectoryPage') },
          { path: 'new', ...page(hr.create, 'NewEmployeePage') },
          { path: 'payroll', ...page(hr.payroll, 'PayrollRunsPage') },
          { path: 'payroll/:id', ...page(hr.payroll, 'PayrollRunPage') },
          { path: 'schedule', ...page(hr.schedule, 'SchedulePage') },
          { path: 'timesheets', ...page(hr.timesheets, 'TimesheetsPage') },
          { path: 'time-off', ...page(hr.docs, 'TimeOffPage') },
          { path: 'documents', ...page(hr.docs, 'HrDocumentsPage') },
          { path: 'documents/:id', ...page(hr.docs, 'HrDocumentPage') },
          { path: ':id', ...page(hr.profile, 'EmployeeProfilePage') },
          { path: ':id/onboarding', ...page(hr.onboarding, 'OnboardingPage') },
        ],
      },

      {
        path: 'vendors',
        element: <ProcurementLayout />,
        children: [
          { index: true, ...page(proc.overview, 'ProcurementOverviewPage') },
          { path: 'directory', ...page(proc.vendors, 'VendorsPage') },
          { path: 'requests', ...page(proc.requests, 'RequestsPage') },
          { path: 'orders', ...page(proc.orders, 'OrdersPage') },
          { path: 'orders/new', ...page(proc.orders, 'OrderEditorPage') },
          { path: 'orders/:id', ...page(proc.orders, 'OrderPage') },
          { path: 'orders/:id/edit', ...page(proc.orders, 'OrderEditorPage') },
          { path: 'receiving', ...page(proc.orders, 'ReceivingPage') },
          { path: 'invoices', ...page(proc.invoices, 'InvoicesPage') },
          { path: 'invoices/new', ...page(proc.invoices, 'InvoiceEditorPage') },
          { path: 'invoices/:id', ...page(proc.invoices, 'InvoicePage') },
          { path: 'invoices/:id/edit', ...page(proc.invoices, 'InvoiceEditorPage') },
          { path: 'payments', ...page(proc.money, 'VendorPaymentsPage') },
          { path: 'performance', ...page(proc.money, 'VendorPerformancePage') },
          { path: ':id', ...page(proc.vendor, 'VendorProfilePage') },
        ],
      },

      {
        path: 'inventory',
        element: <InventoryLayout />,
        children: [
          { index: true, ...page(inv.overview, 'InventoryOverviewPage') },
          { path: 'items', ...page(inv.stock, 'StockPage') },
          { path: 'items/:id', ...page(inv.stock, 'ItemPage') },
          { path: 'transactions', ...page(inv.stock, 'TransactionsPage') },
          { path: 'alerts', ...page(inv.alerts, 'AlertsPage') },
          { path: 'valuation', ...page(inv.valuation, 'ValuationPage') },
          { path: 'assets', ...page(inv.assets, 'AssetsPage') },
          { path: 'assets/:id', ...page(inv.assets, 'AssetPage') },
          { path: 'depreciation', ...page(inv.assets, 'DepreciationPage') },
          { path: 'maintenance', element: <LegacyMaintenanceRedirect /> },
          { path: 'maintenance/:id', element: <LegacyMaintenanceRedirect /> },
        ],
      },

      {
        path: 'operations',
        element: <OperationsLayout />,
        children: [
          { index: true, ...page(ops.overview, 'OperationsOverviewPage') },
          { path: 'checklists', ...page(ops.checklists, 'ChecklistsPage') },
          { path: 'checklists/:id', ...page(ops.checklists, 'ChecklistRunPage') },
          { path: 'tasks', ...page(ops.tasks, 'TasksPage') },
          { path: 'maintenance', ...page(ops.maintenance, 'MaintenancePage') },
          { path: 'maintenance/:id', ...page(ops.maintenance, 'MaintenanceRecordPage') },
          { path: 'incidents', ...page(ops.incidents, 'IncidentsPage') },
          { path: 'incidents/:id', ...page(ops.incidents, 'IncidentPage') },
          { path: 'sops', ...page(ops.sops, 'SopsPage') },
          { path: 'sops/:id', ...page(ops.sops, 'SopPage') },
          { path: 'daily-report', ...page(ops.daily, 'DailyReportPage') },
          { path: 'daily-report/:date', ...page(ops.daily, 'DailyReportPage') },
        ],
      },

      {
        path: 'legal',
        element: <LegalLayout />,
        children: [
          { index: true, ...page(legal.overview, 'LegalOverviewPage') },
          { path: 'calendar', ...page(legal.calendar, 'CalendarPage') },
          { path: 'compliance/:id', ...page(legal.calendar, 'FilingPage') },
          { path: 'corporate', ...page(legal.records, 'CorporateRecordsPage') },
          { path: 'regulatory', ...page(legal.records, 'RegulatoryRecordsPage') },
          { path: 'records/:id', ...page(legal.records, 'RecordPage') },
          { path: 'inspections', ...page(legal.records, 'InspectionsPage') },
          { path: 'inspections/:id', ...page(legal.records, 'InspectionPage') },
          { path: 'contracts', ...page(legal.contracts, 'ContractsPage') },
          { path: 'contracts/:id', ...page(legal.contracts, 'ContractPage') },
          { path: 'insurance', ...page(legal.contracts, 'InsurancePage') },
          { path: 'insurance/:id', ...page(legal.contracts, 'PolicyPage') },
        ],
      },

      { path: 'documents', ...page(docs, 'DocumentsPage') },
      { path: 'documents/:id', ...page(docs, 'DocumentPage') },

      { path: 'reports', element: <ReportsLandingPage /> },

      { path: 'settings', element: <SettingsPage /> },
      { path: 'settings/system', element: <SystemStatusPage /> },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
