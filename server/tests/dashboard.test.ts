import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { ACTION_SEVERITIES, type ActionItem } from '@ember/shared';
import { createApp } from '../src/app';
import { prisma } from '../src/database/client';

const app = createApp();
afterAll(() => prisma.$disconnect());

/** Independent ledger sum for a month, straight from journal lines. */
async function ledgerTotal(month: string, type: 'REVENUE' | 'EXPENSE') {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const lines = await prisma.journalLine.findMany({
    where: {
      account: { type },
      entry: { date: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } },
    },
  });
  const sum = lines.reduce((s, l) => s + l.debitCents - l.creditCents, 0);
  return type === 'REVENUE' ? -sum : sum;
}

describe('GET /api/dashboard/summary', () => {
  it('defaults to the latest closed period and ties to the ledger', async () => {
    const res = await request(app).get('/api/dashboard/summary');
    expect(res.status).toBe(200);
    const d = res.body.data;

    expect(d.businessDate).toBe('2026-11-27');
    expect(d.period).toMatchObject({ month: '2026-10', closed: true });
    expect(d.balancesAsOf).toBe('2026-10-31');
    expect(d.financial.revenue.value).toBe(await ledgerTotal('2026-10', 'REVENUE'));
    expect(d.financial.expenses.value).toBe(await ledgerTotal('2026-10', 'EXPENSE'));
    expect(d.financial.revenue.prior).toBe(await ledgerTotal('2026-09', 'REVENUE'));
    expect(d.financial.operatingIncome.value).toBeGreaterThan(0);
  });

  it('reports current overdue AP/AR and operations counts', async () => {
    const d = (await request(app).get('/api/dashboard/summary')).body.data;
    expect(d.financial.overduePayables.count).toBe(3);
    expect(d.financial.overdueReceivables.count).toBeGreaterThanOrEqual(1);
    expect(d.operations).toMatchObject({ activeEmployees: 8, activeVendors: 16 });
    expect(d.operations.assets.count).toBe(27);
    expect(d.operations.maintenance.overdue).toBe(2);
    expect(d.operations.compliance.dueWithin60Days).toBeGreaterThan(0);
  });

  it('uses the business date for balances in an open period', async () => {
    const d = (await request(app).get('/api/dashboard/summary').query({ month: '2026-11' })).body.data;
    expect(d.period.closed).toBe(false);
    expect(d.balancesAsOf).toBe('2026-11-27');

    // AR at the business date equals open invoices.
    const open = await prisma.customerInvoice.findMany({ where: { status: { not: 'PAID' } } });
    expect(d.financial.accountsReceivable.value).toBe(open.reduce((s, i) => s + i.totalCents - i.paidCents, 0));
  });

  it('validates the month parameter', async () => {
    expect((await request(app).get('/api/dashboard/summary').query({ month: '2026-13' })).status).toBe(400);
    expect((await request(app).get('/api/dashboard/summary').query({ month: '2019-01' })).status).toBe(404);
  });
});

describe('trends and breakdown', () => {
  it('returns 12 months ending in the open month', async () => {
    const points = (await request(app).get('/api/dashboard/trends')).body.data.points;
    expect(points).toHaveLength(12);
    expect(points.at(-1)).toMatchObject({ month: '2026-11', closed: false });
    const oct = points.find((p: { month: string }) => p.month === '2026-10');
    expect(oct.revenue).toBe(await ledgerTotal('2026-10', 'REVENUE'));
    const sumGroups = Object.values(oct.expenses as Record<string, number>).reduce((s, v) => s + v, 0);
    expect(sumGroups).toBe(oct.totalExpenses);
  });

  it('expense breakdown sums to total expenses', async () => {
    const d = (await request(app).get('/api/dashboard/expense-breakdown')).body.data;
    expect(d.month).toBe('2026-10');
    expect(d.totalCents).toBe(await ledgerTotal('2026-10', 'EXPENSE'));
    expect(d.categories[0].amountCents).toBeGreaterThanOrEqual(d.categories[1].amountCents);
  });
});

describe('GET /api/dashboard/action-items', () => {
  it('surfaces the expected business alerts, ranked by severity', async () => {
    const res = await request(app).get('/api/dashboard/action-items');
    expect(res.status).toBe(200);
    const items: ActionItem[] = res.body.data;

    const payables = items.filter((i) => i.category === 'payables');
    expect(payables).toHaveLength(3);
    expect(payables.every((i) => i.link.startsWith('/finance/payables/'))).toBe(true);
    expect(items.some((i) => i.category === 'contracts' && i.title.includes('Insurance renewal'))).toBe(true);
    expect(items.some((i) => i.category === 'people' && i.title.includes('Zawadi') && i.daysUntilDue! < 0)).toBe(true);
    expect(items.some((i) => i.category === 'finance' && i.title.includes('October 2026'))).toBe(true);
    expect(items.some((i) => i.category === 'compliance' && i.title.includes('sales & use tax'))).toBe(true);
    expect(items.some((i) => i.category === 'maintenance' && i.daysUntilDue! < 0)).toBe(true);

    const ranks = items.map((i) => ACTION_SEVERITIES.indexOf(i.severity));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('every action link resolves to a live record', async () => {
    const items: ActionItem[] = (await request(app).get('/api/dashboard/action-items')).body.data;
    // Finance links open real finance pages; other sections use record previews until their modules ship.
    const routes: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
      [/^\/finance\/payables\/([^?]+)$/, (m) => `/api/finance/bills/${m[1]}`],
      [/^\/finance\/receivables\/([^?]+)$/, (m) => `/api/finance/invoices/${m[1]}`],
      [/^\/finance\/periods\/([^?]+)$/, (m) => `/api/finance/periods/${m[1]}`],
      [/^\/finance\/budgets\/([^?]+)(\?.*)?$/, (m) => `/api/finance/budgets/${m[1]}`],
      [/^\/finance\/banking\/reconciliations\/([^?]+)$/, (m) => `/api/finance/reconciliations/${m[1]}`],
      [/^\/finance\/loans\/(.+)$/, (m) => `/api/records/loan/${m[1]}`],
      [/^\/employees\/time-off$/, () => '/api/hr/leave'],
      [/^\/employees\/timesheets$/, () => '/api/hr/timesheets'],
      [/^\/employees\/([^/]+)\/onboarding$/, (m) => `/api/hr/employees/${m[1]}`],
      [/^\/employees\/([^/]+)$/, (m) => `/api/hr/employees/${m[1]}`],
      [/^\/vendors\/requests$/, () => '/api/procurement/requests'],
      [/^\/vendors\/orders\/([^/]+)$/, (m) => `/api/procurement/orders/${m[1]}`],
      [/^\/vendors\/invoices\/([^/]+)$/, (m) => `/api/procurement/invoices/${m[1]}`],
      [/^\/vendors\/([^/]+)$/, (m) => `/api/procurement/vendors/${m[1]}`],
      [/^\/inventory\/maintenance\/(.+)$/, (m) => `/api/assets/maintenance/${m[1]}`],
      [/^\/inventory\/alerts$/, () => '/api/inventory/alerts'],
      [/^\/inventory\/items\/(.+)$/, (m) => `/api/inventory/items/${m[1]}`],
      [/^\/inventory\/assets\/(.+)$/, (m) => `/api/assets/${m[1]}`],
      [/^\/legal\/compliance\/(.+)$/, (m) => `/api/legal/compliance/${m[1]}`],
      [/^\/legal\/(records|contracts|insurance|inspections)\/(.+)$/, (m) => `/api/legal/${m[1]}/${m[2]}`],
      [/^\/operations\/maintenance\/(.+)$/, (m) => `/api/operations/maintenance/${m[1]}`],
      [/^\/operations\/(sops|incidents|checklists)\/(.+)$/, (m) => `/api/operations/${m[1]}/${m[2]}`],
      [/^\/operations\/tasks\?task=(.+)$/, (m) => `/api/operations/tasks/${m[1]}`],
    ];
    for (const item of items) {
      const route = routes.map(([re, to]) => { const m = item.link.match(re); return m ? to(m) : null; }).find(Boolean);
      expect(route, `unmapped link ${item.link}`).toBeTruthy();
      const res = await request(app).get(route!);
      expect(res.status, item.link).toBe(200);
    }
  });

  it('includes finance-module alerts: bank reconciliation and budget overruns', async () => {
    const items: ActionItem[] = (await request(app).get('/api/dashboard/action-items')).body.data;
    expect(items.some((i) => i.title.startsWith('Bank reconciliation: 1 unmatched'))).toBe(true);
    expect(items.some((i) => i.title.startsWith('Over budget:'))).toBe(true);
  });
});

describe('search, records, notifications, me', () => {
  it('searches across record types', async () => {
    const vendor = (await request(app).get('/api/search').query({ q: 'Trinity' })).body.data;
    expect(vendor.groups.find((g: { group: string }) => g.group === 'vendors').hits[0].title).toBe('Trinity River Roasters');

    const employee = (await request(app).get('/api/search').query({ q: 'EO-1003' })).body.data;
    expect(employee.groups[0].hits[0]).toMatchObject({ group: 'employees', title: 'Kwame Mensah' });

    expect((await request(app).get('/api/search').query({ q: 'a' })).status).toBe(400);
  });

  it('returns 404 for unknown records and 400 for unknown types', async () => {
    expect((await request(app).get('/api/records/vendor/does-not-exist')).status).toBe(404);
    expect((await request(app).get('/api/records/spaceship/abc')).status).toBe(400);
  });

  it('marks notifications read', async () => {
    const before = (await request(app).get('/api/notifications')).body.data;
    const unread = before.items.find((n: { read: boolean }) => !n.read);
    expect(unread).toBeDefined();

    const after = (await request(app).patch(`/api/notifications/${unread.id}/read`)).body.data;
    expect(after.unread).toBe(before.unread - 1);

    const all = (await request(app).post('/api/notifications/read-all')).body.data;
    expect(all.unread).toBe(0);
    expect((await request(app).patch('/api/notifications/nope/read')).status).toBe(404);
  });

  it('identifies the current user as the owner', async () => {
    const me = (await request(app).get('/api/me')).body.data;
    expect(me).toMatchObject({ firstName: 'Tendai', role: 'OWNER', jobTitle: 'Owner / General Manager', businessDate: '2026-11-27' });
  });
});
