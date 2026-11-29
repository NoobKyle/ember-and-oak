import { LEDGER_ACCOUNT_TYPES, type LedgerAccountType } from '@ember/shared';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext } from './context';
import { accountMovements } from './ledger';

export interface AccountInput {
  code: string;
  name: string;
  type: LedgerAccountType;
  subtype?: string | null;
  reportingCategory?: string | null;
  parentCode?: string | null;
  description?: string | null;
}

/** Account code ranges by type keep the chart orderly (1xxx assets … 7xxx other expense). */
const CODE_RANGES: Record<LedgerAccountType, [string, string]> = {
  ASSET: ['1000', '1999'],
  LIABILITY: ['2000', '2999'],
  EQUITY: ['3000', '3999'],
  REVENUE: ['4000', '4999'],
  EXPENSE: ['5000', '7999'],
};

const normalFor = (type: LedgerAccountType, subtype?: string | null) =>
  subtype === 'CONTRA_ASSET' || subtype === 'DISTRIBUTIONS' ? (type === 'ASSET' ? 'CREDIT' : 'DEBIT')
  : type === 'ASSET' || type === 'EXPENSE' ? 'DEBIT' : 'CREDIT';

export async function listAccounts(companyId: string, asOf: string, filter: { type?: string; includeInactive?: boolean } = {}) {
  const [accounts, moves, lineCounts] = await Promise.all([
    prisma.ledgerAccount.findMany({
      where: { companyId, ...(filter.type && { type: filter.type }), ...(!filter.includeInactive && { isActive: true }) },
      orderBy: { code: 'asc' },
    }),
    accountMovements(companyId, { to: asOf }),
    prisma.journalLine.groupBy({ by: ['accountId'], where: { entry: { companyId, status: 'POSTED' } }, _count: true }),
  ]);
  const counts = new Map(lineCounts.map((c) => [c.accountId, c._count]));
  return accounts.map((a) => {
    const m = moves.get(a.code) ?? { debitCents: 0, creditCents: 0 };
    const debitPositive = m.debitCents - m.creditCents;
    return {
      id: a.id, code: a.code, name: a.name, type: a.type, subtype: a.subtype, normalBalance: a.normalBalance,
      reportingCategory: a.reportingCategory, parentCode: a.parentCode, description: a.description,
      isActive: a.isActive, isSystem: a.isSystem,
      balanceCents: a.normalBalance === 'CREDIT' ? -debitPositive : debitPositive,
      postedLines: counts.get(a.id) ?? 0,
    };
  });
}

function validate(input: AccountInput) {
  if (!LEDGER_ACCOUNT_TYPES.includes(input.type)) throw AppError.badRequest('Unknown account type');
  if (!/^\d{4}$/.test(input.code)) throw AppError.badRequest('Account code must be four digits');
  const [lo, hi] = CODE_RANGES[input.type];
  if (input.code < lo || input.code > hi) throw AppError.badRequest(`${input.type.toLowerCase()} accounts use codes ${lo}–${hi}`);
}

export async function createAccount(ctx: AccountingContext, input: AccountInput) {
  validate(input);
  const exists = await prisma.ledgerAccount.findUnique({ where: { companyId_code: { companyId: ctx.companyId, code: input.code } } });
  if (exists) throw conflict(`Account ${input.code} already exists (${exists.name})`);
  const account = await prisma.ledgerAccount.create({
    data: { ...input, companyId: ctx.companyId, normalBalance: normalFor(input.type, input.subtype), isSystem: false },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'LedgerAccount', entityId: account.id, summary: `Created account ${account.code} ${account.name}` });
  return account;
}

export async function updateAccount(ctx: AccountingContext, id: string, input: Partial<AccountInput>) {
  const account = await prisma.ledgerAccount.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!account) throw AppError.notFound('Account not found');
  const used = (await prisma.journalLine.count({ where: { accountId: id } })) > 0;
  if (input.type && input.type !== account.type && used) throw conflict('Account type cannot change once the account has transactions');
  if (input.code && input.code !== account.code && used) throw conflict('Account code cannot change once the account has transactions');
  const next = { ...account, ...input } as AccountInput;
  validate(next);
  if (input.code && input.code !== account.code) {
    const clash = await prisma.ledgerAccount.findUnique({ where: { companyId_code: { companyId: ctx.companyId, code: input.code } } });
    if (clash) throw conflict(`Account ${input.code} already exists`);
  }
  const updated = await prisma.ledgerAccount.update({
    where: { id },
    data: { ...input, ...(input.type && { normalBalance: normalFor(input.type, input.subtype ?? account.subtype) }) },
  });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'LedgerAccount', entityId: id, summary: `Updated account ${updated.code}`, changes: input });
  return updated;
}

export async function setAccountActive(ctx: AccountingContext, id: string, active: boolean) {
  const account = await prisma.ledgerAccount.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!account) throw AppError.notFound('Account not found');
  if (!active) {
    if (account.isSystem) throw conflict(`${account.code} ${account.name} is a control account used by automated postings and cannot be deactivated`);
    const m = (await accountMovements(ctx.companyId, { to: ctx.businessDate })).get(account.code);
    const balance = m ? m.debitCents - m.creditCents : 0;
    if (balance !== 0) throw conflict('Only accounts with a zero balance can be deactivated. Move the balance with a journal entry first.');
    const budgeted = await prisma.budgetLine.count({ where: { accountId: id, budget: { status: 'ACTIVE' } } });
    if (budgeted) throw conflict('This account is used in the active budget');
  }
  const updated = await prisma.ledgerAccount.update({ where: { id }, data: { isActive: active } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'LedgerAccount', entityId: id, summary: `${active ? 'Activated' : 'Deactivated'} account ${account.code}` });
  return updated;
}

export async function getAccount(companyId: string, id: string, asOf: string) {
  const list = await listAccounts(companyId, asOf, { includeInactive: true });
  const account = list.find((a) => a.id === id);
  if (!account) throw AppError.notFound('Account not found');
  const firstLine = await prisma.journalLine.findFirst({
    where: { accountId: id, entry: { status: 'POSTED' } },
    orderBy: { entry: { date: 'asc' } },
    select: { entry: { select: { date: true } } },
  });
  return { ...account, firstActivity: firstLine ? toIsoDay(firstLine.entry.date) : null };
}
