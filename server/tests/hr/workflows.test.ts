import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const emp = (n: string) => prisma.employee.findFirstOrThrow({ where: { employeeNumber: n } });

describe('HR overview and directory', () => {
  it('reports headcount, pending items and GL-based payroll expense', async () => {
    const o = (await api().get('/api/hr/overview')).body.data;
    expect(o.headcount).toMatchObject({ total: 9, active: 8, fullTime: 3, partTime: 5, onboarding: 1 });
    expect(o.pendingLeave).toBe(2);
    expect(o.pendingTimesheets).toBeGreaterThan(0);
    // Same number Finance reports for October payroll (wages + employer taxes).
    const lines = await prisma.journalLine.findMany({ where: { account: { code: { in: ['6000', '6010'] } }, entry: { status: 'POSTED', date: { gte: new Date('2026-10-01'), lte: new Date('2026-10-31T23:59:59Z') } } } });
    expect(o.monthlyPayroll.totalCents).toBe(lines.reduce((s, l) => s + l.debitCents - l.creditCents, 0));
    expect(o.milestones.some((m: { type: string }) => m.type === 'START_DATE')).toBe(true);
    expect(o.reviews.some((r: { name: string; overdue: boolean }) => r.name === 'Zawadi Mwangi' && r.overdue)).toBe(true);
  });

  it('searches the directory and returns full profiles', async () => {
    const list = (await api().get('/api/hr/employees').query({ q: 'barista' })).body.data;
    expect(list.length).toBeGreaterThanOrEqual(4);
    const kwame = await emp('EO-1003');
    const profile = (await api().get(`/api/hr/employees/${kwame.id}`)).body.data;
    expect(profile).toMatchObject({ employeeNumber: 'EO-1003', manager: { name: 'Wanjiru Kamau' }, flsaStatus: 'NON_EXEMPT' });
    expect(profile.emergencyContact.name).toBe('Akosua Mensah');
    expect(profile.directReports.length).toBeGreaterThanOrEqual(4);
    expect(profile.history.some((h: { type: string }) => h.type === 'COMPENSATION_CHANGE')).toBe(true);
    expect(profile.documents.some((d: { documentType: string }) => d.documentType === 'EMPLOYMENT_AGREEMENT')).toBe(true);
  });
});

describe('onboarding workflow', () => {
  it('blocks activation until every step is done, then activates', async () => {
    const kofi = await emp('EO-1009');
    const blocked = await api().post(`/api/hr/employees/${kofi.id}/onboarding/activate`);
    expect(blocked.status).toBe(409);
    const missing = blocked.body.error.details.map((d: { step: string }) => d.step);
    expect(missing).toEqual(expect.arrayContaining(['agreement', 'checklist', 'handbook']));

    const agreement = await api().post(`/api/hr/employees/${kofi.id}/onboarding/agreement`);
    expect(agreement.status).toBe(201);
    const doc = await prisma.document.findFirstOrThrow({ where: { employeeId: kofi.id, documentType: 'EMPLOYMENT_AGREEMENT' } });
    expect(doc.body).toContain('Kofi Asante');
    expect(doc.body).toContain('$13.50 per hour');

    const tasks = await prisma.checklistTask.findMany({ where: { employeeId: kofi.id, kind: 'ONBOARDING', required: true, completedOn: null } });
    for (const t of tasks) await api().post(`/api/hr/employees/${kofi.id}/checklist/${t.id}`).send({ done: true });
    await api().post(`/api/hr/employees/${kofi.id}/onboarding/handbook`).send({});

    const done = await api().post(`/api/hr/employees/${kofi.id}/onboarding/activate`);
    expect(done.status).toBe(200);
    expect(done.body.data.status).toBe('ACTIVE');
    expect(done.body.data.history[0]).toMatchObject({ type: 'HIRE' });
  });

  it('creates a new employee with an assigned ID and checklist', async () => {
    const bar = await prisma.department.findFirstOrThrow({ where: { code: 'BAR' } });
    const res = await api().post('/api/hr/employees').send({
      firstName: 'Nia', lastName: 'Otieno', jobTitle: 'Barista', departmentId: bar.id, employmentType: 'PART_TIME',
      payType: 'HOURLY', payRateCents: 14_00, flsaStatus: 'NON_EXEMPT', hireDate: '2026-12-14',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ employeeNumber: 'EO-1010', status: 'ONBOARDING' });
    expect(res.body.data.onboarding.steps.find((s: { key: string }) => s.key === 'id').done).toBe(true);
    expect(res.body.data.checklist.length).toBeGreaterThan(5);

    const belowMin = await api().post('/api/hr/employees').send({ ...res.body.data, firstName: 'X', lastName: 'Y', jobTitle: 'Barista', employmentType: 'PART_TIME', payType: 'HOURLY', payRateCents: 5_00, flsaStatus: 'NON_EXEMPT', hireDate: '2026-12-14' });
    expect(belowMin.status).toBe(400);
  });
});

describe('employee lifecycle', () => {
  it('records promotions and compensation changes in history', async () => {
    const amara = await emp('EO-1005');
    const promo = await api().post(`/api/hr/employees/${amara.id}/promote`).send({ jobTitle: 'Senior Barista', payRateCents: 15_00, effectiveDate: '2026-11-27', reason: 'Strong review' });
    expect(promo.body.data).toMatchObject({ jobTitle: 'Senior Barista', payRateCents: 15_00 });
    expect(promo.body.data.history[0]).toMatchObject({ type: 'PROMOTION' });

    const comp = await api().post(`/api/hr/employees/${amara.id}/compensation`).send({ payType: 'HOURLY', payRateCents: 15_25, effectiveDate: '2026-11-27', reason: 'Market adjustment' });
    expect(comp.body.data.payRateCents).toBe(15_25);
    expect(comp.body.data.history[0]).toMatchObject({ type: 'COMPENSATION_CHANGE' });
  });

  it('terminates: removes future shifts, creates offboarding tasks, excludes from payroll', async () => {
    const zawadi = await emp('EO-1008');
    const future = await prisma.shift.count({ where: { employeeId: zawadi.id, date: { gt: new Date('2026-11-27T23:00:00Z') } } });
    expect(future).toBeGreaterThan(0);
    const res = await api().post(`/api/hr/employees/${zawadi.id}/terminate`).send({ date: '2026-11-27', type: 'VOLUNTARY', reason: 'Moving to Austin', rehireEligible: true });
    expect(res.body.data.status).toBe('TERMINATED');
    expect(res.body.data.checklist.filter((t: { kind: string }) => t.kind === 'OFFBOARDING').length).toBeGreaterThan(3);
    expect(await prisma.shift.count({ where: { employeeId: zawadi.id, date: { gt: new Date('2026-11-27T23:00:00Z') } } })).toBe(0);

    const run = await api().post('/api/hr/payroll-runs').send({ periodStart: '2026-12-07', periodEnd: '2026-12-20', payDate: '2026-12-25', employeeIds: [zawadi.id] });
    expect(run.status).toBe(409);
  });
});

describe('scheduling, timesheets and attendance', () => {
  it('flags overtime and attendance for the Thanksgiving week', async () => {
    const t = (await api().get('/api/hr/timesheets').query({ week: '2026-11-23' })).body.data;
    const row = (n: string) => t.rows.find((r: { employee: { employeeNumber: string } }) => r.employee.employeeNumber === n);
    expect(row('EO-1003').overtime).toBe(true);
    expect(row('EO-1003').totals.overtimeMinutes).toBe(30);
    expect(row('EO-1005').lines.some((l: { attendance: string }) => l.attendance === 'LATE')).toBe(true);
    expect(row('EO-1007').missed.some((m: { attendance: string }) => m.attendance === 'ABSENT')).toBe(true);
  });

  it('rejects overlapping shifts and warns about approved leave', async () => {
    const thandiwe = await emp('EO-1004');
    const existing = await prisma.shift.findFirstOrThrow({ where: { employeeId: thandiwe.id, date: { gt: new Date('2026-11-28') } } });
    const day = existing.date.toISOString().slice(0, 10);
    const overlap = await api().post('/api/hr/shifts').send({ employeeId: thandiwe.id, date: day, startMinute: existing.startMinute + 30, endMinute: existing.endMinute + 30 });
    expect(overlap.status).toBe(409);
    const wanjiru = await emp('EO-1002');
    const onLeave = await api().post('/api/hr/shifts').send({ employeeId: wanjiru.id, date: '2027-01-05', startMinute: 420, endMinute: 960, breakMinutes: 30 });
    expect(onLeave.status).toBe(201);
    expect(onLeave.body.data.warning).toMatch(/vacation/);
  });

  it('copies a week of shifts forward', async () => {
    const res = await api().post('/api/hr/shifts/copy-week').send({ fromWeek: '2026-11-30', toWeek: '2026-12-14' });
    expect(res.body.data.created).toBeGreaterThan(10);
  });
});

describe('payroll runs post to the general ledger', () => {
  let runId = '';

  it('drafts a run from approved timesheets only', async () => {
    const res = await api().post('/api/hr/payroll-runs').send({ periodStart: '2026-11-23', periodEnd: '2026-12-06', payDate: '2026-12-11' });
    expect(res.status).toBe(201);
    runId = res.body.data.id;
    const kwame = res.body.data.items.find((i: { employee: { employeeNumber: string } }) => i.employee.employeeNumber === 'EO-1003');
    // Only Nov 23–24 are approved for Kwame (9 + 9.5 h); pending time is not paid yet.
    expect(kwame.regularMinutes + kwame.overtimeMinutes).toBe((9 + 9.5) * 60);
    const wanjiru = res.body.data.items.find((i: { employee: { employeeNumber: string } }) => i.employee.employeeNumber === 'EO-1002');
    expect(wanjiru.grossCents).toBe(1_769_23);
    for (const i of res.body.data.items) {
      expect(i.netCents + i.employeeTaxesCents).toBe(i.grossCents);
      expect(i.employerCostCents).toBe(i.grossCents + i.employerTaxesCents);
    }
    expect((await api().post('/api/hr/payroll-runs').send({ periodStart: '2026-11-30', periodEnd: '2026-12-13', payDate: '2026-12-18' })).status).toBe(409);
  });

  it('lets the owner adjust hours on a draft, with overtime at 1.5×', async () => {
    const run = (await api().get(`/api/hr/payroll-runs/${runId}`)).body.data;
    const kwame = run.items.find((i: { employee: { employeeNumber: string } }) => i.employee.employeeNumber === 'EO-1003');
    const res = await api().patch(`/api/hr/payroll-runs/${runId}/items/${kwame.id}`).send({ regularMinutes: 80 * 60, overtimeMinutes: 30 });
    const updated = res.body.data.items.find((i: { id: string }) => i.id === kwame.id);
    expect(updated.grossCents).toBe(18_00 * 80 + 13_50);
  });

  it('approval posts a balanced accrual: wages to 6000, employer taxes to 6010', async () => {
    const before = { wages: await balance('6000'), taxes: await balance('6010'), accrued: await balance('2200') };
    const res = await api().post(`/api/hr/payroll-runs/${runId}/approve`);
    expect(res.status).toBe(200);
    const run = res.body.data;
    expect(run.status).toBe('APPROVED');
    expect(await balance('6000')).toBe(before.wages + run.totals.grossCents);
    expect(await balance('6010')).toBe(before.taxes + run.totals.employerTaxesCents);
    expect(await balance('2200')).toBe(before.accrued - run.totals.netCents);
    const entry = (await api().get(`/api/finance/journal/${run.accrualEntry.id}`)).body.data;
    expect(entry.totals.difference).toBe(0);
    expect(run.lockedTimeEntries).toBeGreaterThan(0);
    // Posted payroll appears in the December income statement (accrued at period end Dec 6).
    const is = (await api().get('/api/finance/reports/income-statement').query({ from: '2026-12-01', to: '2026-12-31' })).body.data;
    const payrollRow = is.sections.find((s: { key: string }) => s.key === 'operating').rows.find((r: { code: string }) => r.code === '6000');
    expect(payrollRow.amounts[0]).toBe(run.totals.grossCents);

    const edit = await api().patch(`/api/hr/payroll-runs/${runId}/items/${run.items[0].id}`).send({ regularMinutes: 1, overtimeMinutes: 0 });
    expect(edit.status).toBe(409);
  });

  it('paying disburses net pay from cash and clears accrued payroll', async () => {
    const before = { cash: await balance('1000'), accrued: await balance('2200') };
    const res = await api().post(`/api/hr/payroll-runs/${runId}/pay`).send({});
    expect(res.body.data.status).toBe('PAID');
    expect(await balance('1000')).toBe(before.cash - res.body.data.totals.netCents);
    expect(await balance('2200')).toBe(before.accrued + res.body.data.totals.netCents);
    expect((await api().post(`/api/hr/payroll-runs/${runId}/pay`).send({})).status).toBe(409);
  });
});

describe('time off', () => {
  it('approves and denies requests; the pending count follows', async () => {
    const pending = (await api().get('/api/hr/leave').query({ status: 'PENDING' })).body.data;
    expect(pending).toHaveLength(2);
    const noReason = await api().post(`/api/hr/leave/${pending[0].id}/decision`).send({ decision: 'DENIED' });
    expect(noReason.status).toBe(400);
    await api().post(`/api/hr/leave/${pending[0].id}/decision`).send({ decision: 'APPROVED', note: 'Enjoy' });
    await api().post(`/api/hr/leave/${pending[1].id}/decision`).send({ decision: 'DENIED', note: 'Short-staffed that day' });
    expect((await api().get('/api/hr/overview')).body.data.pendingLeave).toBe(0);
    expect((await api().post(`/api/hr/leave/${pending[0].id}/decision`).send({ decision: 'APPROVED' })).status).toBe(409);
  });
});

describe('HR documents and dashboard', () => {
  it('lists documents by type and reads their text', async () => {
    const reviews = (await api().get('/api/hr/documents').query({ type: 'PERFORMANCE_REVIEW' })).body.data;
    expect(reviews.length).toBeGreaterThanOrEqual(5);
    const doc = (await api().get(`/api/hr/documents/${reviews[0].id}`)).body.data;
    expect(doc.body).toMatch(/Performance Review/);
    const disciplinary = (await api().get('/api/hr/documents').query({ type: 'DISCIPLINARY' })).body.data;
    expect(disciplinary[0].employee.name).toBe('Amara Okonkwo');
  });

  it('filing a performance review updates review dates and history', async () => {
    const amina = await emp('EO-1006');
    const res = await api().post('/api/hr/documents').send({ employeeId: amina.id, documentType: 'PERFORMANCE_REVIEW', title: 'Performance Review 2026-11 – Amina Diallo', body: '# Review\n\nMeets expectations.' });
    expect(res.status).toBe(201);
    const after = await emp('EO-1006');
    expect(after.lastReviewOn?.toISOString().slice(0, 10)).toBe('2026-11-27');
    expect(after.nextReviewOn!.getTime()).toBeGreaterThan(after.lastReviewOn!.getTime());
  });

  it('the executive dashboard surfaces HR approvals', async () => {
    await reseed();
    const items = (await api().get('/api/dashboard/action-items')).body.data as Array<{ id: string; link: string }>;
    expect(items.some((i) => i.id.startsWith('leave:'))).toBe(true);
    expect(items.some((i) => i.id === 'timesheets:pending')).toBe(true);
    expect(items.some((i) => i.id.startsWith('onboarding:') && i.link.endsWith('/onboarding'))).toBe(true);
  });
});
