import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, balance, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const emp = async (n: string) => (await prisma.employee.findFirstOrThrow({ where: { employeeNumber: n } })).id;
const run = async (key: string, date = TODAY) => {
  const runs = (await api().get(`/api/operations/checklists?date=${date}`)).body.data as Array<{ id: string; template: { name: string; kind: string } }>;
  const t = await prisma.checklistTemplate.findFirstOrThrow({ where: { key } });
  return runs.find((r) => r.template.name === t.name)!;
};

describe('operations dashboard', () => {
  it('reports open and overdue tasks, maintenance, equipment status, checklists and incidents', async () => {
    const d = (await api().get('/api/operations/overview')).body.data;
    expect(d.tasks.open).toBeGreaterThan(0);
    expect(d.tasks.overdue).toBeGreaterThan(0);
    expect(d.maintenance.outstanding).toBe(await prisma.maintenanceTask.count({ where: { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'] } } }));
    expect(d.maintenance.byStatus.WAITING_PARTS).toBe(1);
    const rf003 = d.equipment.readings.find((r: { asset: { assetTag: string } }) => r.asset.assetTag === 'RF-003');
    expect(rf003).toMatchObject({ outOfRange: true, value: 42 });
    expect(d.checklists.today.find((c: { kind: string }) => c.kind === 'OPENING').status).toBe('COMPLETED');
    expect(d.incidents.recent[0].number).toBe('INC-1007');
    expect(d.sops.reviewsOverdue).toBe(1);
  });
});

describe('checklists', () => {
  it('records who completed each item and when, and refuses sign-off with required items open', async () => {
    const closing = await run('closing');
    const amina = await emp('EO-1006');
    const detail = (await api().get(`/api/operations/checklists/${closing.id}`)).body.data;
    expect(detail).toMatchObject({ status: 'OPEN', editable: true });
    const first = detail.items[0];
    const res = await api().patch(`/api/operations/checklists/${closing.id}/items/${first.id}`).send({ done: true, completedById: amina });
    expect(res.status).toBe(200);
    const item = res.body.data.items[0];
    expect(item).toMatchObject({ done: true, completedBy: { id: amina, name: 'Amina Diallo' } });
    expect(item.completedAt.slice(0, 10)).toBe(TODAY);
    const early = await api().post(`/api/operations/checklists/${closing.id}/complete`).send({ completedById: amina });
    expect(early.status).toBe(409);
    expect(early.body.error.message).toMatch(/13 required items still open/);
    for (const i of detail.items.slice(1)) await api().patch(`/api/operations/checklists/${closing.id}/items/${i.id}`).send({ done: true, completedById: amina });
    const done = await api().post(`/api/operations/checklists/${closing.id}/complete`).send({ completedById: amina, notes: 'Quiet close.' });
    expect(done.body.data).toMatchObject({ status: 'COMPLETED', completedBy: { name: 'Amina Diallo' }, progress: { percent: 100 } });
    expect((await api().patch(`/api/operations/checklists/${closing.id}/items/${first.id}`).send({ done: false, completedById: amina })).status).toBe(409);
  });

  it('locks missed checklists from earlier days', async () => {
    const missed = await run('closing', '2026-11-23');
    const detail = (await api().get(`/api/operations/checklists/${missed.id}`)).body.data;
    expect(detail.status).toBe('MISSED');
    const res = await api().patch(`/api/operations/checklists/${missed.id}/items/${detail.items[2].id}`).send({ done: true, completedById: await emp('EO-1003') });
    expect(res.status).toBe(409);
  });

  it('an out-of-range reading needs a note and can raise a maintenance request for the equipment', async () => {
    const temps = await run('temps');
    const detail = (await api().get(`/api/operations/checklists/${temps.id}`)).body.data;
    const pm = detail.items.find((i: { label: string }) => i.label.startsWith('PM · Reach-in freezer'));
    const kwame = await emp('EO-1003');
    expect((await api().patch(`/api/operations/checklists/${temps.id}/items/${pm.id}`).send({ value: 8, completedById: kwame })).status).toBe(400);
    const res = await api().patch(`/api/operations/checklists/${temps.id}/items/${pm.id}`).send({ value: 8, note: 'Product moved to RF-001 freezer shelf.', completedById: kwame });
    expect(res.body.data.items.find((i: { id: string }) => i.id === pm.id)).toMatchObject({ outOfRange: true, value: 8 });
    const raised = await api().post(`/api/operations/checklists/${temps.id}/items/${pm.id}/maintenance`).send({ reportedById: kwame });
    expect(raised.status).toBe(201);
    const task = await prisma.maintenanceTask.findUniqueOrThrow({ where: { id: raised.body.data.maintenanceTaskId }, include: { asset: true } });
    expect(task).toMatchObject({ type: 'REPAIR', priority: 'HIGH', status: 'OPEN', requestedById: kwame });
    expect(task.asset!.assetTag).toBe('RF-004');
    expect(task.requestNumber).toMatch(/^MR-10\d\d$/);
    expect((await api().post(`/api/operations/checklists/${temps.id}/items/${pm.id}/maintenance`).send({ reportedById: kwame })).status).toBe(409);
  });

  it('keeps a completion history by checklist', async () => {
    const h = (await api().get('/api/operations/checklists/history?from=2026-11-20&to=2026-11-26')).body.data;
    const closing = h.byTemplate.find((t: { name: string }) => t.name === 'Closing checklist');
    expect(closing).toMatchObject({ runs: 6, completed: 5, missed: 1 }); // Nov 26 closed for Thanksgiving
    expect(h.runs.every((r: { status: string; completedBy: unknown }) => r.status !== 'COMPLETED' || r.completedBy)).toBe(true);
  });
});

describe('operational tasks', () => {
  it('records who completed a task and when; a done task can’t be completed again', async () => {
    const wanjiru = await emp('EO-1002');
    const created = await api().post('/api/operations/tasks').send({ title: 'Replace patio umbrella bases', dueDate: '2026-12-01', priority: 'LOW', assignedToId: wanjiru });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: 'OPEN', number: expect.stringMatching(/^OT-10\d\d$/), assignedTo: { name: 'Wanjiru Kamau' } });
    const id = created.body.data.id;
    expect((await api().post(`/api/operations/tasks/${id}/action`).send({ action: 'start', actorEmployeeId: wanjiru })).body.data.status).toBe('IN_PROGRESS');
    const done = await api().post(`/api/operations/tasks/${id}/action`).send({ action: 'complete', actorEmployeeId: wanjiru, note: 'Bases bolted down.' });
    expect(done.body.data).toMatchObject({ status: 'DONE', completedBy: { name: 'Wanjiru Kamau' }, completionNote: 'Bases bolted down.' });
    expect(done.body.data.completedAt.slice(0, 10)).toBe(TODAY);
    expect(done.body.data.history.map((h: { summary: string }) => h.summary)).toEqual(expect.arrayContaining([expect.stringMatching(/completed OT-/)]));
    expect((await api().post(`/api/operations/tasks/${id}/action`).send({ action: 'complete', actorEmployeeId: wanjiru })).status).toBe(409);
  });

  it('lists overdue tasks', async () => {
    const rows = (await api().get('/api/operations/tasks?overdue=true')).body.data;
    expect(rows.map((t: { title: string }) => t.title)).toEqual(expect.arrayContaining(['Schedule hood and exhaust cleaning', 'Update allergen signage at the bar']));
    expect(rows.every((t: { isOverdue: boolean }) => t.isOverdue)).toBe(true);
  });
});

describe('incidents', () => {
  it('reports an incident, creates a follow-up task, and closes only after corrective action and follow-up', async () => {
    const thandiwe = await emp('EO-1004');
    const tendai = await emp('EO-1001');
    const res = await api().post('/api/operations/incidents').send({
      occurredAt: '2026-11-27T09:20', category: 'INJURY', severity: 'LOW', title: 'Cut finger on broken glass', location: 'Dish area',
      description: 'A glass broke in the dish rack and cut a finger while unloading.', immediateAction: 'Cleaned and bandaged; glass swept up.',
      reportedById: thandiwe, people: [{ employeeId: thandiwe, role: 'EMPLOYEE', injured: true }],
    });
    expect(res.status).toBe(201);
    const id = res.body.data.id;
    expect(res.body.data).toMatchObject({ number: 'INC-1008', status: 'OPEN', people: [{ name: 'Thandiwe Ndlovu', injured: true }], closeBlocker: expect.stringMatching(/corrective action/) });
    expect((await api().post(`/api/operations/incidents/${id}/status`).send({ status: 'CLOSED', actorEmployeeId: tendai })).status).toBe(409);
    const upd = await api().patch(`/api/operations/incidents/${id}`).send({
      rootCause: 'Chipped glass left in service.', correctiveAction: 'Discard chipped glassware at the dish station.',
      followUpRequired: 'Audit glassware for chips', followUpDue: '2026-12-01', followUpAssigneeId: await emp('EO-1007'),
    });
    expect(upd.body.data).toMatchObject({ status: 'ACTION_REQUIRED', followUpTask: { status: 'OPEN', assignedTo: { name: 'Emeka Eze' } } });
    const blocked = await api().post(`/api/operations/incidents/${id}/status`).send({ status: 'CLOSED', actorEmployeeId: tendai });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/follow-up/);
    await api().post(`/api/operations/tasks/${upd.body.data.followUpTask.id}/action`).send({ action: 'complete', actorEmployeeId: await emp('EO-1007') });
    // Only a manager or the owner can close it.
    expect((await api().post(`/api/operations/incidents/${id}/status`).send({ status: 'CLOSED', actorEmployeeId: thandiwe })).status).toBe(409);
    const closed = await api().post(`/api/operations/incidents/${id}/status`).send({ status: 'CLOSED', actorEmployeeId: tendai });
    expect(closed.body.data).toMatchObject({ status: 'CLOSED', closedBy: { name: 'Tendai Moyo' }, closedOn: TODAY });
  });

  it('an equipment incident can open a maintenance request on the asset', async () => {
    const ice = await prisma.asset.findFirstOrThrow({ where: { assetTag: 'RF-005' } });
    const res = await api().post('/api/operations/incidents').send({
      occurredAt: '2026-11-27T07:05', category: 'EQUIPMENT', severity: 'MEDIUM', title: 'Ice machine leaking onto the floor', description: 'Water pooling under RF-005 at opening.',
      reportedById: await emp('EO-1003'), assetId: ice.id, openMaintenance: true,
    });
    expect(res.body.data.maintenance).toMatchObject({ status: 'OPEN', title: 'Ice machine leaking onto the floor' });
  });
});

describe('daily management report', () => {
  it('computes the day from sales, labor, checklists and incidents', async () => {
    const r = (await api().get('/api/operations/daily-report/2026-11-21')).body.data;
    const sales = await prisma.dailySales.findFirstOrThrow({ where: { date: new Date('2026-11-21T12:00:00Z') } });
    expect(r.sales).toMatchObject({ netCents: sales.netCents, transactions: sales.transactions });
    expect(r.labor.staff.length).toBeGreaterThan(0);
    expect(r.checklists.length).toBe(4);
    expect(r.incidents.map((i: { number: string }) => i.number)).toContain('INC-1007');
    expect(r.notes.manager.name).toBe('Tendai Moyo');
    expect(r.temperatureExceptions.length).toBe(2);
  });

  it('saves manager notes; only a manager can sign the report', async () => {
    expect((await api().put(`/api/operations/daily-report/${TODAY}`).send({ managerId: await emp('EO-1004'), notes: 'x' })).status).toBe(409);
    const res = await api().put(`/api/operations/daily-report/${TODAY}`).send({ managerId: await emp('EO-1002'), notes: 'Black Friday prep.', submit: true });
    expect(res.body.data.notes).toMatchObject({ notes: 'Black Friday prep.', manager: { name: 'Wanjiru Kamau' } });
    expect(res.body.data.notes.submittedAt).toBeTruthy();
  });
});

describe('maintenance workflow', () => {
  it('assign → start → waiting for parts → resolve (draft 6400 bill) → close, with invalid moves refused', async () => {
    const t = await prisma.maintenanceTask.findFirstOrThrow({ where: { title: 'Replace sun-faded patio umbrellas' } });
    const go = (body: object) => api().post(`/api/operations/maintenance/${t.id}/transition`).send(body);
    expect((await go({ action: 'start' })).status).toBe(409); // not assigned yet
    const vendor = await prisma.vendor.findFirstOrThrow({ where: { name: 'Lone Star Restaurant Supply' } });
    expect((await go({ action: 'assign', vendorId: vendor.id })).body.data).toMatchObject({ status: 'ASSIGNED', vendor: { name: vendor.name } });
    expect((await go({ action: 'start' })).body.data.status).toBe('IN_PROGRESS');
    expect((await go({ action: 'waitingParts' })).status).toBe(400); // needs a note
    expect((await go({ action: 'waitingParts', note: 'Umbrellas on order' })).body.data).toMatchObject({ status: 'WAITING_PARTS', statusNote: 'Umbrellas on order' });
    expect((await go({ action: 'close', actorEmployeeId: await emp('EO-1001') })).status).toBe(409); // not resolved
    expect((await go({ action: 'start' })).body.data.status).toBe('IN_PROGRESS');
    const rm = await balance('6400');
    const resolved = await api().post(`/api/operations/maintenance/${t.id}/resolve`).send({
      completedOn: TODAY, resolution: 'Two umbrellas replaced.', costMethod: 'VENDOR_BILL', costCents: 318_00, billNumber: 'LSR-55120',
    });
    expect(resolved.body.data).toMatchObject({ status: 'RESOLVED', resolvedOn: TODAY, bill: { status: 'DRAFT', amountCents: 318_00 } });
    expect(await balance('6400')).toBe(rm); // nothing posts until the bill is approved
    expect((await go({ action: 'close', actorEmployeeId: await emp('EO-1004') })).status).toBe(409); // barista can't close
    const closed = await go({ action: 'close', actorEmployeeId: await emp('EO-1002'), note: 'Checked on the patio.' });
    expect(closed.body.data).toMatchObject({ status: 'CLOSED', closedBy: { name: 'Wanjiru Kamau' }, closedOn: TODAY });
    expect(closed.body.data.history.length).toBeGreaterThanOrEqual(6);
    expect((await go({ action: 'reopen' })).status).toBe(409);
    expect((await api().post(`/api/finance/bills/${resolved.body.data.bill.id}/approve`)).status).toBe(200);
    expect(await balance('6400')).toBe(rm + 318_00);
  });

  it('cancelling the only open repair puts the asset back in service', async () => {
    const asset = await prisma.asset.findFirstOrThrow({ where: { assetTag: 'EQ-005' } });
    const created = await api().post('/api/operations/maintenance').send({ type: 'REPAIR', title: 'Bulk grinder jammed', assetId: asset.id, priority: 'HIGH', dueDate: '2026-11-28', assetDown: true });
    expect((await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } })).status).toBe('UNDER_REPAIR');
    await api().post(`/api/operations/maintenance/${created.body.data.id}/transition`).send({ action: 'cancel', note: 'Cleared the jam ourselves.' });
    expect((await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } })).status).toBe('IN_SERVICE');
  });
});
