import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/database/client';
import { accountId, api, balance, line, reseed } from './helpers';

beforeAll(reseed);
afterAll(async () => {
  await reseed();
  await prisma.$disconnect();
});

const NOV = '2026-11-20'; // November 2026 is the open period

describe('double-entry posting engine', () => {
  it('saves an unbalanced draft but refuses to post it', async () => {
    const [cash, supplies] = await Promise.all([accountId('1000'), accountId('6960')]);
    const draft = await api().post('/api/finance/journal').send({
      date: NOV, memo: 'Unbalanced draft', lines: [line(supplies, 5_000, 0), line(cash, 0, 4_000)],
    });
    expect(draft.status).toBe(201);
    expect(draft.body.data).toMatchObject({ status: 'DRAFT', totals: { debits: 5_000, credits: 4_000, difference: 1_000 } });

    const post = await api().post(`/api/finance/journal/${draft.body.data.id}/post`);
    expect(post.status).toBe(400);
    expect(post.body.error.message).toMatch(/out of balance/);
    expect(post.body.error.details).toMatchObject({ debits: 5_000, credits: 4_000 });
  });

  it('rejects fractional cents and lines with both sides', async () => {
    const [cash, supplies] = await Promise.all([accountId('1000'), accountId('6960')]);
    const fractional = await api().post('/api/finance/journal').send({ date: NOV, memo: 'x', lines: [line(supplies, 10.5, 0), line(cash, 0, 10.5)] });
    expect(fractional.status).toBe(400);
    const bothSides = await api().post('/api/finance/journal').send({ date: NOV, memo: 'x', lines: [line(supplies, 100, 100), line(cash, 0, 0)] });
    expect(bothSides.status).toBe(400);
  });

  it('posts a balanced entry, moves balances, and numbers entries sequentially', async () => {
    const [cash, supplies] = await Promise.all([accountId('1000'), accountId('6960')]);
    const before = { cash: await balance('1000'), supplies: await balance('6960') };
    const last = await prisma.journalEntry.aggregate({ _max: { entryNumber: true } });

    const draft = await api().post('/api/finance/journal').send({
      date: NOV, memo: 'Bought steaming pitchers', reference: 'TEST-1', lines: [line(supplies, 8_450, 0), line(cash, 0, 8_450)],
    });
    expect(draft.body.data.number).toBe(`JE-${String(last._max.entryNumber! + 1).padStart(5, '0')}`);
    const posted = await api().post(`/api/finance/journal/${draft.body.data.id}/post`);
    expect(posted.status).toBe(200);
    expect(posted.body.data.status).toBe('POSTED');

    expect(await balance('1000')).toBe(before.cash - 8_450);
    expect(await balance('6960')).toBe(before.supplies + 8_450);
  });

  it('never edits or deletes a posted entry', async () => {
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { status: 'POSTED', reference: 'TEST-1' } });
    const edit = await api().patch(`/api/finance/journal/${entry.id}`).send({ date: NOV, memo: 'changed', lines: [] });
    expect(edit.status).toBe(400); // schema requires lines; with lines it is 409:
    const [cash, supplies] = await Promise.all([accountId('1000'), accountId('6960')]);
    const edit2 = await api().patch(`/api/finance/journal/${entry.id}`).send({ date: NOV, memo: 'changed', lines: [line(supplies, 1, 0), line(cash, 0, 1)] });
    expect(edit2.status).toBe(409);
    expect((await api().delete(`/api/finance/journal/${entry.id}`)).status).toBe(409);
  });

  it('reverses a posted entry so the pair nets to zero', async () => {
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { status: 'POSTED', reference: 'TEST-1' } });
    const before = await balance('6960');
    const rev = await api().post(`/api/finance/journal/${entry.id}/reverse`).send({ date: '2026-11-21' });
    expect(rev.status).toBe(201);
    expect(rev.body.data).toMatchObject({ status: 'POSTED', source: 'REVERSAL', reversalOf: { id: entry.id } });
    expect(await balance('6960')).toBe(before - 8_450);

    const original = await api().get(`/api/finance/journal/${entry.id}`);
    expect(original.body.data.reversedBy.id).toBe(rev.body.data.id);
    expect((await api().post(`/api/finance/journal/${entry.id}/reverse`).send({})).status).toBe(409);
    expect((await api().post(`/api/finance/journal/${rev.body.data.id}/reverse`).send({})).status).toBe(409);
  });

  it('correction posts a reversal and opens an editable draft copy', async () => {
    const [cash, marketing] = await Promise.all([accountId('1000'), accountId('6500')]);
    const draft = await api().post('/api/finance/journal').send({ date: NOV, memo: 'Flyers (wrong amount)', lines: [line(marketing, 12_000, 0), line(cash, 0, 12_000)] });
    await api().post(`/api/finance/journal/${draft.body.data.id}/post`);
    const res = await api().post(`/api/finance/journal/${draft.body.data.id}/correct`).send({ date: NOV });
    expect(res.status).toBe(201);
    const copy = await api().get(`/api/finance/journal/${res.body.data.draftId}`);
    expect(copy.body.data).toMatchObject({ status: 'DRAFT', totals: { debits: 12_000 } });
    expect(copy.body.data.memo).toMatch(/^Correction of JE-/);
  });

  it('blocks posting into a closed period and to inactive accounts', async () => {
    const [cash, supplies] = await Promise.all([accountId('1000'), accountId('6960')]);
    const oct = await api().post('/api/finance/journal').send({ date: '2026-10-15', memo: 'Back-dated', lines: [line(supplies, 100, 0), line(cash, 0, 100)] });
    const res = await api().post(`/api/finance/journal/${oct.body.data.id}/post`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/2026-10 accounting period is closed/);

    const other = await api().post('/api/finance/accounts').send({ code: '6990', name: 'Test expense', type: 'EXPENSE', subtype: 'OPERATING' });
    expect(other.status).toBe(201);
    await api().post(`/api/finance/accounts/${other.body.data.id}/deactivate`);
    const d = await api().post('/api/finance/journal').send({ date: NOV, memo: 'x', lines: [line(other.body.data.id, 100, 0), line(cash, 0, 100)] });
    expect((await api().post(`/api/finance/journal/${d.body.data.id}/post`)).status).toBe(409);
  });

  it('routes sub-ledger entries back to their source document', async () => {
    const bill = await prisma.vendorBill.findFirstOrThrow({ where: { status: 'PAID' } });
    const res = await api().post(`/api/finance/journal/${bill.accrualEntryId}/reverse`).send({});
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/vendor bill/);
  });

  it('protects control accounts and non-zero balances from deactivation', async () => {
    const res = await api().post(`/api/finance/accounts/${await accountId('2000')}/deactivate`);
    expect(res.status).toBe(409);
    const withBalance = await api().post(`/api/finance/accounts/${await accountId('6500')}/deactivate`);
    expect(withBalance.status).toBe(409);
  });
});
