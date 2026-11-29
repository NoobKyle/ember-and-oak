import { AppError } from '../../utils/AppError';
import { conflict, type Db } from '../accounting/context';
import { canApprove } from './workflow';

type Person = { id: string; firstName: string; lastName: string; preferredName: string | null; jobTitle: string; status: string; user?: { role: string } | null };

export const personName = (e: Pick<Person, 'firstName' | 'lastName' | 'preferredName'> | null | undefined) =>
  e ? `${e.preferredName ?? e.firstName} ${e.lastName}` : null;

/** id → { id, name, jobTitle } for every employee, so records that store employee ids can show names. */
export async function peopleMap(db: Db, companyId: string) {
  const rows = await db.employee.findMany({ where: { companyId }, include: { user: { select: { role: true } } } });
  return new Map(rows.map((e) => [e.id, { id: e.id, name: personName(e)!, jobTitle: e.jobTitle, role: e.user?.role ?? null }]));
}

export type PeopleMap = Awaited<ReturnType<typeof peopleMap>>;
export const ref = (people: PeopleMap, id: string | null | undefined) => (id ? people.get(id) ?? null : null);

/** The employee acting on a record must exist and be working (not terminated). */
export async function requireActiveEmployee(db: Db, companyId: string, id: string, label = 'Employee') {
  const e = await db.employee.findFirst({ where: { id, companyId }, include: { user: { select: { role: true } } } });
  if (!e) throw AppError.badRequest(`${label} not found`);
  if (e.status === 'TERMINATED') throw conflict(`${personName(e)} is no longer employed`);
  return e;
}

/** Approvals and close-outs need a manager or the owner. */
export async function requireApprover(db: Db, companyId: string, id: string, action: string) {
  const e = await requireActiveEmployee(db, companyId, id);
  if (!canApprove(e.user?.role)) throw conflict(`${personName(e)} (${e.jobTitle}) can't ${action}; a manager or the owner must do it`);
  return e;
}

/** Next sequential human-facing number, e.g. OT-1012, from the highest existing one. */
export function nextNumber(prefix: string, existing: Array<string | null>, start = 1001, width = 0): string {
  const nums = existing.map((n) => (n?.startsWith(`${prefix}-`) ? Number(n.slice(prefix.length + 1)) : NaN)).filter(Number.isFinite);
  const next = nums.length ? Math.max(...nums) + 1 : start;
  return `${prefix}-${width ? String(next).padStart(width, '0') : next}`;
}
