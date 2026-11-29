import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/database/client';
import { runSeed } from '../../src/database/seeds';

export const app = createApp();
export const api = () => request(app);

/** Tests that write data reset the database before and after, so files stay independent. */
export const reseed = () => runSeed(prisma);

export async function accountId(code: string) {
  return (await prisma.ledgerAccount.findFirstOrThrow({ where: { code } })).id;
}

/** Debit-positive posted balance of an account through a date. */
export async function balance(code: string, through = '2099-12-31') {
  const lines = await prisma.journalLine.findMany({
    where: { account: { code }, entry: { status: 'POSTED', date: { lte: new Date(`${through}T23:59:59Z`) } } },
  });
  return lines.reduce((s, l) => s + l.debitCents - l.creditCents, 0);
}

export const line = (accountId: string, debitCents: number, creditCents: number, memo?: string) => ({ accountId, debitCents, creditCents, memo });
