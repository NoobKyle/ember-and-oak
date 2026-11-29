import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { api, reseed } from '../accounting/helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const TODAY = '2026-11-27';
const emp = async (n: string) => (await prisma.employee.findFirstOrThrow({ where: { employeeNumber: n } })).id;
const sopBy = async (title: string) => prisma.sop.findFirstOrThrow({ where: { title } });

const content = {
  purpose: 'Make sure catering orders leave complete, on time and food-safe.',
  scope: 'All catering orders over $100.',
  responsibilities: [{ role: 'Shift supervisor', duty: 'Packs and checks the order against the invoice.' }],
  materials: ['Insulated carriers', 'Catering checklist'],
  steps: [{ text: 'Print the order the day before.' }, { text: 'Pack hot coffee in carriers no more than 30 minutes before pickup.' }, { text: 'Check items against the invoice with a second person.' }],
  changeSummary: 'First issue.',
};

describe('SOP library', () => {
  it('lists the ten procedures with document ID, owner, revision, status and next review', async () => {
    const rows = (await api().get('/api/operations/sops')).body.data;
    expect(rows).toHaveLength(10); // includes the equipment shutdown draft
    const all = (await api().get('/api/operations/sops?includeArchived=true')).body.data;
    expect(all.length).toBeGreaterThanOrEqual(rows.length);
    const cash = rows.find((s: { title: string }) => s.title.startsWith('Cash handling'));
    expect(cash).toMatchObject({ docNumber: 'SOP-MGMT-001', status: 'APPROVED', revision: 3, owner: { name: 'Wanjiru Kamau' }, department: { code: 'MGMT' } });
    const closing = rows.find((s: { title: string }) => s.title === 'Store closing');
    expect(closing).toMatchObject({ status: 'APPROVED', revision: 2, pending: { revision: 3, status: 'IN_REVIEW' } });
    expect(rows.find((s: { title: string }) => s.title === 'Cleaning and sanitation').reviewOverdue).toBe(true);
  });
});


describe('SOP approvals', () => {
  it('create → submit → a barista can’t approve → the author can’t approve → a manager approves', async () => {
    const kwame = await emp('EO-1003');
    const wanjiru = await emp('EO-1002');
    const tendai = await emp('EO-1001');
    const bar = await prisma.department.findFirstOrThrow({ where: { code: 'BAR' } });
    const created = await api().post('/api/operations/sops').send({ ...content, title: 'Catering order preparation', departmentId: bar.id, ownerId: kwame, authorId: wanjiru });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect(created.body.data).toMatchObject({ docNumber: 'SOP-BAR-003', status: 'DRAFT', current: null, pending: { revision: 1, status: 'DRAFT' } });

    expect((await api().post(`/api/operations/sops/${id}/review`).send({ decision: 'APPROVE', reviewerId: tendai })).status).toBe(409); // not submitted
    expect((await api().post(`/api/operations/sops/${id}/submit`).send({ actorEmployeeId: wanjiru })).body.data.status).toBe('IN_REVIEW');
    expect((await api().patch(`/api/operations/sops/${id}/draft`).send({ scope: 'Changed' })).status).toBe(409); // locked in review

    const barista = await api().post(`/api/operations/sops/${id}/review`).send({ decision: 'APPROVE', reviewerId: kwame });
    expect(barista.status).toBe(409);
    expect(barista.body.error.message).toMatch(/manager or the owner/);
    expect((await api().post(`/api/operations/sops/${id}/review`).send({ decision: 'APPROVE', reviewerId: wanjiru })).body.error.message).toMatch(/own revision/);

    const approved = await api().post(`/api/operations/sops/${id}/review`).send({ decision: 'APPROVE', reviewerId: tendai });
    expect(approved.body.data).toMatchObject({ status: 'APPROVED', current: { revision: 1, status: 'APPROVED', approvedBy: { name: 'Tendai Moyo' }, approvedOn: TODAY, effectiveOn: TODAY }, nextReviewOn: '2027-11-27', pending: null });
  });

  it('requesting changes sends the revision back to draft with the reviewer’s note', async () => {
    const sop = await sopBy('Store closing');
    const sent = await api().post(`/api/operations/sops/${sop.id}/review`).send({ decision: 'REQUEST_CHANGES', reviewerId: await emp('EO-1002'), note: 'Say how long the bin should drain.' });
    expect(sent.body.data).toMatchObject({ status: 'APPROVED', current: { revision: 2 }, pending: { revision: 3, status: 'REJECTED', reviewNote: 'Say how long the bin should drain.' } });
    const edited = await api().patch(`/api/operations/sops/${sop.id}/draft`).send({ changeSummary: 'Ice bin drained for 10 minutes before sanitizing.' });
    expect(edited.body.data.pending).toMatchObject({ status: 'DRAFT', changeSummary: 'Ice bin drained for 10 minutes before sanitizing.' });
  });

  it('revising an approved SOP keeps the old revision effective until the new one is approved, then supersedes it', async () => {
    const sop = await sopBy('Cash handling and drawer reconciliation');
    const kwame = await emp('EO-1003');
    const rev = await api().post(`/api/operations/sops/${sop.id}/revisions`).send({
      authorId: kwame, changeSummary: 'Safe drop threshold lowered to $300.',
      steps: [
        { text: 'Start each drawer with a $200 float counted and signed for by the cashier.' },
        { text: 'Count every drawer with a second person present (two-person rule).' },
        { text: 'Skim to the safe when the drawer exceeds $300.' },
      ],
    });
    expect(rev.status).toBe(201);
    expect(rev.body.data).toMatchObject({ status: 'APPROVED', current: { revision: 3 }, pending: { revision: 4, status: 'DRAFT' } });
    expect((await api().post(`/api/operations/sops/${sop.id}/revisions`).send({ authorId: kwame })).status).toBe(409); // one draft at a time
    await api().post(`/api/operations/sops/${sop.id}/submit`).send({ actorEmployeeId: kwame });
    const approved = (await api().post(`/api/operations/sops/${sop.id}/review`).send({ decision: 'APPROVE', reviewerId: await emp('EO-1002') })).body.data;
    expect(approved.current).toMatchObject({ revision: 4, status: 'APPROVED' });
    expect(approved.revisions.map((r: { revision: number; status: string }) => `${r.revision}:${r.status}`)).toEqual(['4:APPROVED', '3:SUPERSEDED', '2:SUPERSEDED', '1:SUPERSEDED']);
    const r4 = approved.revisions[0];
    expect(r4.changes).toEqual(expect.arrayContaining([expect.stringMatching(/^Steps: 1 added, 7 removed$/)]));
    expect(approved.revisions[1].changes).toEqual(expect.arrayContaining(['Steps: 2 added', 'Responsibilities: 1 added']));
  });

  it('archives and restores; archived SOPs leave the active list', async () => {
    const sop = await sopBy('Equipment shutdown and power loss');
    expect((await api().post(`/api/operations/sops/${sop.id}/archive`).send({ actorEmployeeId: await emp('EO-1007') })).status).toBe(409); // not a manager
    const archived = await api().post(`/api/operations/sops/${sop.id}/archive`).send({ actorEmployeeId: await emp('EO-1001'), reason: 'Merged into the maintenance SOP.' });
    expect(archived.body.data).toMatchObject({ status: 'ARCHIVED', archivedOn: TODAY });
    const active = (await api().get('/api/operations/sops')).body.data;
    expect(active.some((s: { id: string }) => s.id === sop.id)).toBe(false);
    expect((await api().post(`/api/operations/sops/${sop.id}/revisions`).send({ authorId: await emp('EO-1007') })).status).toBe(409);
    const restored = await api().post(`/api/operations/sops/${sop.id}/restore`).send({ actorEmployeeId: await emp('EO-1001') });
    expect(restored.body.data.status).toBe('DRAFT');
  });

  it('a periodic review with no changes moves the next review date', async () => {
    const sop = await sopBy('Cleaning and sanitation');
    const res = await api().post(`/api/operations/sops/${sop.id}/confirm-review`).send({ actorEmployeeId: await emp('EO-1002') });
    expect(res.body.data).toMatchObject({ reviewOverdue: false, nextReviewOn: '2027-11-27' });
  });
});
