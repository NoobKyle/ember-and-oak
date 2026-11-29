import type { ActionItem } from '@ember/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/database/client';
import { syncReminders } from '../../src/services/compliance/calendar';
import { api, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const emp = async (n: string) => (await prisma.employee.findFirstOrThrow({ where: { employeeNumber: n } })).id;
const companyId = async () => (await prisma.company.findFirstOrThrow()).id;
type Entry = { id: string; source: string; sourceId: string; title: string; dueDate: string; stage: string; link: string };

describe('compliance calendar', () => {
  it('brings filings, renewals, insurance, contracts, inspections, equipment inspections and SOP reviews into one list', async () => {
    const entries: Entry[] = (await api().get('/api/legal/calendar')).body.data;
    const sources = new Set(entries.map((e) => e.source));
    for (const s of ['FILING', 'LEGAL_RECORD', 'INSURANCE', 'CONTRACT', 'INSPECTION', 'MAINTENANCE', 'SOP_REVIEW']) expect(sources, s).toContain(s);
    expect(entries.map((e) => e.dueDate)).toEqual([...entries.map((e) => e.dueDate)].sort());
    const bop = entries.find((e) => e.title === 'Insurance renewal: Business owner’s policy 2026')!;
    expect(bop).toMatchObject({ dueDate: '2026-12-31', stage: 'UPCOMING' });
    const pest = entries.find((e) => e.title.startsWith('Notice deadline: Pest control'))!;
    expect(pest).toMatchObject({ dueDate: '2026-12-01', stage: 'DUE_SOON' });
    const sop = entries.find((e) => e.source === 'SOP_REVIEW' && e.title.includes('Cleaning'))!;
    expect(sop.stage).toBe('OVERDUE');
    // Overdue items show even before the window start.
    const later: Entry[] = (await api().get('/api/legal/calendar?from=2026-12-01&to=2026-12-31')).body.data;
    expect(later.some((e) => e.stage === 'OVERDUE')).toBe(true);
    expect(later.every((e) => e.stage === 'OVERDUE' || (e.dueDate >= '2026-12-01' && e.dueDate <= '2026-12-31'))).toBe(true);
  });

  it('marking a filing done records the confirmation and schedules the next period on a business day', async () => {
    const item = await prisma.complianceItem.findFirstOrThrow({ where: { title: 'Texas sales & use tax return – Nov 2026' } });
    const tendai = await emp('EO-1001');
    const res = await api().post(`/api/legal/compliance/${item.id}/complete`).send({ completedOn: TODAY, completedById: tendai, confirmationRef: 'TXC-2612-90017' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'COMPLETED', completedBy: { name: 'Tendai Moyo' }, confirmationRef: 'TXC-2612-90017', stage: 'DONE' });
    expect(res.body.data.next).toMatchObject({ title: 'Texas sales & use tax return – Dec 2026', dueDate: '2027-01-20', status: 'UPCOMING' });
    expect((await api().post(`/api/legal/compliance/${item.id}/complete`).send({ completedOn: TODAY, completedById: tendai })).status).toBe(409);
    const prev = (await api().get(`/api/legal/compliance/${res.body.data.next.id}`)).body.data;
    expect(prev.previous).toMatchObject({ id: item.id, confirmationRef: 'TXC-2612-90017' });
  });
});

describe('reminders', () => {
  it('creates one notification per obligation and stage; running again creates none', async () => {
    const id = await companyId();
    const again = await syncReminders(prisma, id, TODAY);
    expect(again.created).toBe(0);
    const owner = await prisma.user.findFirstOrThrow({ where: { role: 'OWNER' } });
    const bop = await prisma.insurancePolicy.findFirstOrThrow({ where: { policyNumber: 'RMI-BOP-2026-44817' } });
    const n = await prisma.notification.findMany({ where: { userId: owner.id, key: { startsWith: `reminder:INSURANCE:${bop.id}` } } });
    expect(n.map((x) => x.key)).toEqual([`reminder:INSURANCE:${bop.id}:UPCOMING`]);
    expect(n[0]!).toMatchObject({ type: 'REMINDER', link: `/legal/insurance/${bop.id}` });
    // Two weeks on, the same renewal reaches DUE_SOON and gets a second, more urgent reminder.
    const later = await syncReminders(prisma, id, '2026-12-17');
    expect(later.created).toBeGreaterThan(0);
    const keys = (await prisma.notification.findMany({ where: { userId: owner.id, key: { startsWith: `reminder:INSURANCE:${bop.id}` } } })).map((x) => x.key).sort();
    expect(keys).toEqual([`reminder:INSURANCE:${bop.id}:DUE_SOON`, `reminder:INSURANCE:${bop.id}:UPCOMING`]);
  });

  it('ops reminders also go to the manager', async () => {
    const mgr = await prisma.user.findFirstOrThrow({ where: { role: 'MANAGER' } });
    const n = await prisma.notification.findMany({ where: { userId: mgr.id, key: { startsWith: 'reminder:SOP_REVIEW:' } } });
    expect(n.length).toBeGreaterThan(0);
  });

  it('completing an obligation clears its unread reminders', async () => {
    const item = await prisma.complianceItem.findFirstOrThrow({ where: { title: 'Federal tax deposit (Form 941) – Nov 2026' } });
    const key = `reminder:FILING:${item.id}:UPCOMING`;
    expect(await prisma.notification.findFirst({ where: { key, readAt: null } })).toBeTruthy();
    await api().post(`/api/legal/compliance/${item.id}/complete`).send({ completedOn: TODAY, completedById: await emp('EO-1001'), confirmationRef: 'EFTPS 27026420' });
    expect(await prisma.notification.findFirst({ where: { key, readAt: null } })).toBeNull();
    const next = await prisma.complianceItem.findFirstOrThrow({ where: { title: 'Federal tax deposit (Form 941) – Dec 2026' } });
    expect(next.dueDate.toISOString().slice(0, 10)).toBe('2027-01-15');
  });

  it('the notification bell syncs on read', async () => {
    await prisma.notification.deleteMany({ where: { key: { startsWith: 'reminder:' } } });
    const res = await request(createApp()).get('/api/notifications');
    expect(res.body.data.items.some((i: { title: string }) => i.title.startsWith('Notice deadline: Pest control'))).toBe(true);
  });
});

describe('dashboard alerts', () => {
  it('include renewals, contract deadlines, SOP reviews and operations exceptions', async () => {
    const items: ActionItem[] = (await api().get('/api/dashboard/action-items')).body.data;
    expect(items.find((i) => i.title === 'Insurance renewal: Business owner’s policy 2026')).toMatchObject({ category: 'contracts', severity: 'medium' });
    expect(items.find((i) => i.title.startsWith('Notice deadline: Pest control'))).toMatchObject({ category: 'contracts', severity: 'high' });
    expect(items.find((i) => i.title.startsWith('SOP review overdue: Cleaning'))).toMatchObject({ category: 'operations' });
    expect(items.find((i) => i.title.startsWith('Temperature out of range'))).toMatchObject({ severity: 'high' });
    expect(items.some((i) => i.title.startsWith('Missed checklist: Daily cleaning log'))).toBe(true);
    expect(items.some((i) => i.title === 'Open incident: Bar refrigerator holding dairy above 41°F')).toBe(true);
    expect(items.some((i) => i.title.startsWith('Task overdue: Schedule hood'))).toBe(true);
  });
});

describe('legal records, contracts and insurance', () => {
  it('keeps corporate and regulatory records linked to their documents', async () => {
    const corp = (await api().get('/api/legal/records?kind=CORPORATE')).body.data;
    expect(corp.map((r: { type: string }) => r.type)).toEqual(expect.arrayContaining(['LLC_FORMATION', 'OPERATING_AGREEMENT', 'OWNERSHIP', 'EIN', 'COMMERCIAL_LEASE']));
    const ownership = corp.find((r: { type: string }) => r.type === 'OWNERSHIP');
    expect(ownership.details).toEqual(expect.arrayContaining([{ label: 'Total contributed', value: expect.stringContaining('$100,000.00') }]));
    const contributions = await prisma.journalLine.aggregate({ where: { account: { code: '3000' } }, _sum: { creditCents: true, debitCents: true } });
    expect((contributions._sum.creditCents ?? 0) - (contributions._sum.debitCents ?? 0)).toBe(100_000_00);
    const permit = (await api().get('/api/legal/records?kind=PERMIT')).body.data.find((r: { type: string }) => r.type === 'FOOD_ESTABLISHMENT');
    expect(permit).toMatchObject({ status: 'ACTIVE', expiresOn: '2027-05-31', document: { title: 'Food Establishment Permit 2026–27' } });
    const detail = (await api().get(`/api/legal/records/${permit.id}`)).body.data;
    expect(detail.previousTerms).toHaveLength(1);
    const doc = (await api().get(`/api/documents/${detail.document.id}`)).body.data;
    expect(doc.links.map((l: { href: string }) => l.href)).toContain(`/legal/records/${permit.id}`);
  });

  it('renewing a record keeps the old term as superseded', async () => {
    const r = await prisma.legalRecord.findFirstOrThrow({ where: { type: 'WORKERS_COMP_NOTICE' } });
    const res = await api().post(`/api/legal/records/${r.id}/renew`).send({ issuedOn: TODAY, expiresOn: '2027-12-31' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'ACTIVE', expiresOn: '2027-12-31', previousTerms: [{ id: r.id, status: 'SUPERSEDED' }] });
    expect((await api().post(`/api/legal/records/${r.id}/renew`).send({ issuedOn: TODAY, expiresOn: '2028-12-31' })).status).toBe(409);
  });

  it('tracks contract dates and renewals', async () => {
    const rows = (await api().get('/api/legal/contracts')).body.data;
    expect(rows.length).toBe(17);
    const lease = rows.find((c: { type: string }) => c.type === 'LEASE');
    expect(lease).toMatchObject({ counterparty: 'Davis Street Properties LLC', endDate: '2035-02-28', noticeBy: '2034-09-01', document: { title: 'Commercial Lease – 418 W Davis St, Suite 100' } });
    const pest = rows.find((c: { title: string }) => c.title === 'Pest control service agreement');
    expect(pest).toMatchObject({ status: 'EXPIRING', vendor: null, autoRenew: true, noticeBy: '2026-12-01' });
    const renewed = await api().post(`/api/legal/contracts/${pest.id}/renew`).send({ newEndDate: '2027-12-31', note: 'Same price.' });
    expect(renewed.body.data).toMatchObject({ status: 'ACTIVE', endDate: '2027-12-31', noticeBy: '2027-12-01' });
    const detail = (await api().get(`/api/legal/contracts/${lease.id}`)).body.data;
    expect(detail.spend.yearToDateCents).toBeGreaterThan(0);
  });

  it('shows insurance coverage and premiums billed, and renews into a new term', async () => {
    const policies = (await api().get('/api/legal/insurance')).body.data;
    const bop = policies.find((p: { type: string }) => p.type === 'BOP');
    expect(bop).toMatchObject({ status: 'PENDING_RENEWAL', expiresOn: '2026-12-31', carrier: { name: 'Redbud Mutual Insurance' } });
    const detail = (await api().get(`/api/legal/insurance/${bop.id}`)).body.data;
    expect(detail.premiums.billedThisTermCents).toBe(11 * 395_00);
    expect(detail.coverages[0]).toMatchObject({ label: 'General liability – each occurrence', limitCents: 1_000_000_00 });
    const renewed = await api().post(`/api/legal/insurance/${bop.id}/renew`).send({ policyNumber: 'RMI-BOP-2027-50211', effectiveOn: '2027-01-01', expiresOn: '2027-12-31', premiumCents: 4_030_00 });
    expect(renewed.status).toBe(201);
    expect(renewed.body.data).toMatchObject({ status: 'ACTIVE', title: 'Business owner’s policy 2027', otherTerms: expect.arrayContaining([expect.objectContaining({ status: 'RENEWED' })]) });
    const entries: Entry[] = (await api().get('/api/legal/calendar')).body.data;
    expect(entries.some((e) => e.sourceId === bop.id)).toBe(false);
  });

  it('records inspections and requires a follow-up for uncorrected violations', async () => {
    const base = { date: TODAY, authority: 'City of Dallas, Environmental Health', type: 'FOLLOW_UP', result: 'PASS_WITH_VIOLATIONS', score: 91,
      violations: [{ code: '4-501.11', description: 'RF-003 door gasket torn.', severity: 'MAJOR', corrected: false }] };
    expect((await api().post('/api/legal/inspections').send(base)).status).toBe(400);
    const res = await api().post('/api/legal/inspections').send({ ...base, followUpDue: '2026-12-11' });
    expect(res.body.data).toMatchObject({ number: 'INS-1004', openViolations: 1, followUpDue: '2026-12-11' });
    let entries: Entry[] = (await api().get('/api/legal/calendar')).body.data;
    expect(entries.some((e) => e.id === `INSPECTION:${res.body.data.id}:followup`)).toBe(true);
    await api().post(`/api/legal/inspections/${res.body.data.id}/correct`).send({ index: 0, correctedOn: TODAY });
    entries = (await api().get('/api/legal/calendar')).body.data;
    expect(entries.some((e) => e.id === `INSPECTION:${res.body.data.id}:followup`)).toBe(false);
  });

  it('the legal overview summarizes the entity and what is due', async () => {
    const o = (await api().get('/api/legal/overview')).body.data;
    expect(o.entity).toMatchObject({ legalName: 'Ember & Oak Coffee Co., LLC', entityType: 'LLC', ein: '00-1847392' });
    expect(o.inspections.latestHealth).toMatchObject({ number: 'INS-1004', score: 91 }); // the follow-up recorded above
    expect(o.calendar.upcoming.length).toBeGreaterThan(0);
  });
});
