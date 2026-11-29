import type { CalendarSource, ReminderStage, complianceCompleteSchema, complianceCreateSchema } from '@ember/shared';
import { MAINTENANCE_OPEN_STATUSES } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, daysBetween, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { contractDates } from '../legal/contracts';
import { stampFor } from '../operations/checklists';
import { peopleMap, ref, requireActiveEmployee } from '../operations/people';
import { parseJson } from '../operations/sops';
import { nextByRecurrence, nextFilingDue, REMINDER_WINDOWS, reminderStage, rollToBusinessDay } from './schedule';

export interface CalendarEntry {
  id: string;
  source: CalendarSource;
  sourceId: string;
  kind: 'FILING' | 'RENEWAL' | 'CONTRACT' | 'INSPECTION' | 'REVIEW';
  category: string;
  title: string;
  authority: string | null;
  dueDate: string;
  daysUntil: number;
  stage: ReminderStage;
  done: boolean;
  completedOn: string | null;
  link: string;
}

const day = (d: Date | null | undefined) => (d ? toIsoDay(d) : null);

function entry(today: string, e: Omit<CalendarEntry, 'daysUntil' | 'stage' | 'done' | 'completedOn'> & { completedOn?: string | null; window?: { lead: number; soon: number } }): CalendarEntry {
  const w = e.window ?? REMINDER_WINDOWS[e.kind]!;
  const done = Boolean(e.completedOn);
  const { window: _w, ...rest } = e;
  return { ...rest, completedOn: e.completedOn ?? null, done, daysUntil: daysBetween(today, e.dueDate), stage: done ? 'DONE' : reminderStage(e.dueDate, today, w.lead, w.soon) };
}

/**
 * Every dated obligation in one list: filings, permit and license expirations, insurance
 * renewals, contract notice deadlines and expirations, inspection follow-ups, equipment
 * inspections and SOP reviews. Nothing is stored here; each entry points back to its record.
 */
export async function complianceCalendar(db: Db, companyId: string, today: string, opts: { from?: string; to?: string; source?: CalendarSource; includeDone?: boolean } = {}) {
  const from = opts.from ?? addDays(today, -30);
  const to = opts.to ?? addDays(today, 365);
  const [filings, records, policies, contracts, inspections, maintenance, sops] = await Promise.all([
    db.complianceItem.findMany({ where: { companyId, status: { in: opts.includeDone ? ['UPCOMING', 'COMPLETED'] : ['UPCOMING'] } } }),
    db.legalRecord.findMany({ where: { companyId, status: { in: ['ACTIVE', 'PENDING'] }, expiresOn: { not: null } } }),
    db.insurancePolicy.findMany({ where: { companyId, status: { in: ['ACTIVE', 'PENDING_RENEWAL'] } }, include: { carrier: { select: { name: true } } } }),
    db.vendorContract.findMany({ where: { companyId, endDate: { not: null } }, include: { vendor: { select: { name: true } } } }),
    db.regulatoryInspection.findMany({ where: { companyId }, orderBy: { date: 'desc' } }),
    db.maintenanceTask.findMany({ where: { companyId, type: 'INSPECTION', status: { in: [...MAINTENANCE_OPEN_STATUSES] } } }),
    db.sop.findMany({ where: { companyId, status: 'APPROVED', nextReviewOn: { not: null } } }),
  ]);
  const out: CalendarEntry[] = [];
  for (const f of filings) {
    out.push(entry(today, {
      id: `FILING:${f.id}`, source: 'FILING', sourceId: f.id, kind: (f.kind === 'RENEWAL' ? 'RENEWAL' : f.kind === 'INSPECTION' ? 'INSPECTION' : 'FILING'), category: f.category,
      title: f.title, authority: f.authority, dueDate: toIsoDay(f.dueDate), completedOn: day(f.completedOn), link: `/legal/compliance/${f.id}`,
    }));
  }
  for (const r of records) {
    out.push(entry(today, {
      id: `LEGAL_RECORD:${r.id}`, source: 'LEGAL_RECORD', sourceId: r.id, kind: 'RENEWAL', category: r.kind, title: `Renew: ${r.title}`, authority: r.issuer,
      dueDate: toIsoDay(r.expiresOn!), link: `/legal/records/${r.id}`, window: { lead: r.renewalLeadDays, soon: Math.min(30, r.renewalLeadDays) },
    }));
  }
  for (const p of policies) {
    out.push(entry(today, {
      id: `INSURANCE:${p.id}`, source: 'INSURANCE', sourceId: p.id, kind: 'RENEWAL', category: 'INSURANCE', title: `Insurance renewal: ${p.title}`,
      authority: p.carrier?.name ?? null, dueDate: toIsoDay(p.expiresOn), link: `/legal/insurance/${p.id}`,
    }));
  }
  for (const c of contracts) {
    const d = contractDates({ status: c.status, startDate: toIsoDay(c.startDate), endDate: day(c.endDate), renewalDate: day(c.renewalDate), noticeDays: c.noticeDays, autoRenew: c.autoRenew }, today);
    if (d.status === 'EXPIRED') continue;
    const party = c.vendor?.name ?? c.counterparty;
    // Insurance contracts are tracked through their policies.
    if (d.noticeBy && !d.noticePassed && c.type !== 'INSURANCE') {
      out.push(entry(today, {
        id: `CONTRACT:${c.id}:notice`, source: 'CONTRACT', sourceId: c.id, kind: 'CONTRACT', category: c.type,
        title: `Notice deadline: ${c.title}${c.autoRenew ? ' (auto-renews)' : ''}`, authority: party, dueDate: d.noticeBy, link: `/legal/contracts/${c.id}`, window: { lead: 60, soon: 14 },
      }));
    }
    if (c.type !== 'INSURANCE') {
      out.push(entry(today, {
        id: `CONTRACT:${c.id}:end`, source: 'CONTRACT', sourceId: c.id, kind: 'CONTRACT', category: c.type,
        title: `${c.autoRenew ? 'Renews' : 'Expires'}: ${c.title}`, authority: party, dueDate: d.renewsOn ?? day(c.endDate)!, link: `/legal/contracts/${c.id}`,
        window: c.autoRenew ? { lead: 30, soon: 7 } : undefined,
      }));
    }
  }
  const latestByAuthority = new Map<string, (typeof inspections)[number]>();
  for (const i of inspections) {
    const violations = parseJson<Array<{ corrected: boolean }>>(i.violations, []);
    if (i.followUpDue && violations.some((v) => !v.corrected)) {
      out.push(entry(today, {
        id: `INSPECTION:${i.id}:followup`, source: 'INSPECTION', sourceId: i.id, kind: 'INSPECTION', category: 'HEALTH',
        title: `Correct cited violations (${i.number})`, authority: i.authority, dueDate: toIsoDay(i.followUpDue), link: `/legal/inspections/${i.id}`,
      }));
    }
    if (!latestByAuthority.has(`${i.authority}:${i.type === 'FIRE' ? 'FIRE' : 'HEALTH'}`)) latestByAuthority.set(`${i.authority}:${i.type === 'FIRE' ? 'FIRE' : 'HEALTH'}`, i);
  }
  for (const i of latestByAuthority.values()) {
    if (!i.nextExpected) continue;
    out.push(entry(today, {
      id: `INSPECTION:${i.id}:next`, source: 'INSPECTION', sourceId: i.id, kind: 'INSPECTION', category: i.type === 'FIRE' ? 'FIRE' : 'HEALTH',
      title: `Expected ${i.type === 'FIRE' ? 'fire' : 'health'} inspection (window opens)`, authority: i.authority, dueDate: toIsoDay(i.nextExpected), link: `/legal/inspections/${i.id}`,
    }));
  }
  for (const m of maintenance) {
    out.push(entry(today, {
      id: `MAINTENANCE:${m.id}`, source: 'MAINTENANCE', sourceId: m.id, kind: 'INSPECTION', category: 'EQUIPMENT', title: m.title,
      authority: null, dueDate: toIsoDay(m.dueDate), link: `/operations/maintenance/${m.id}`,
    }));
  }
  for (const s of sops) {
    out.push(entry(today, {
      id: `SOP_REVIEW:${s.id}`, source: 'SOP_REVIEW', sourceId: s.id, kind: 'REVIEW', category: 'SOP', title: `Review ${s.docNumber} ${s.title}`,
      authority: null, dueDate: toIsoDay(s.nextReviewOn!), link: `/operations/sops/${s.id}`,
    }));
  }
  return out
    .filter((e) => (!opts.source || e.source === opts.source) && e.dueDate <= to && (e.dueDate >= from || (!e.done && e.dueDate < today)))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}

// ── Reminders → notifications ──────────────────────────────────────────────

const STAGE_TYPE: Partial<Record<ReminderStage, string>> = { OVERDUE: 'ALERT', DUE_TODAY: 'WARNING', DUE_SOON: 'WARNING', UPCOMING: 'REMINDER' };
const OPS_SOURCES = new Set<CalendarSource>(['MAINTENANCE', 'SOP_REVIEW']);

const whenText = (e: CalendarEntry) =>
  e.stage === 'OVERDUE' ? `was due ${e.dueDate} (${-e.daysUntil} day${e.daysUntil === -1 ? '' : 's'} ago)`
  : e.stage === 'DUE_TODAY' ? 'is due today'
  : `is due ${e.dueDate} (in ${e.daysUntil} day${e.daysUntil === 1 ? '' : 's'})`;

/**
 * Turns calendar stages into notifications. Each (entry, stage) pair gets one notification,
 * keyed so the sync can run any number of times. Reminders for obligations that have since
 * been completed are marked read.
 */
export async function syncReminders(db: Db, companyId: string, today: string) {
  const [entries, users] = await Promise.all([
    complianceCalendar(db, companyId, today, { from: addDays(today, -365), to: addDays(today, 120) }),
    db.user.findMany({ where: { companyId, status: 'ACTIVE', role: { in: ['OWNER', 'MANAGER'] } } }),
  ]);
  const owner = users.find((u) => u.role === 'OWNER');
  const manager = users.find((u) => u.role === 'MANAGER');
  const live = entries.filter((e) => !e.done && e.stage !== 'NONE');
  const existing = new Set((await db.notification.findMany({ where: { companyId, key: { startsWith: 'reminder:' } }, select: { userId: true, key: true } })).map((n) => `${n.userId}|${n.key}`));
  let created = 0;
  for (const e of live) {
    const recipients = [owner, ...(OPS_SOURCES.has(e.source) ? [manager] : [])].filter((u): u is NonNullable<typeof u> => Boolean(u));
    for (const u of recipients) {
      const key = `reminder:${e.id}:${e.stage}`;
      if (existing.has(`${u.id}|${key}`)) continue;
      await db.notification.create({
        data: {
          companyId, userId: u.id, key, type: STAGE_TYPE[e.stage] ?? 'REMINDER', link: e.link, createdAt: stampFor(today),
          title: e.stage === 'OVERDUE' ? `Overdue: ${e.title}` : e.title,
          message: `${e.title}${e.authority ? ` (${e.authority})` : ''} ${whenText(e)}.`,
        },
      });
      existing.add(`${u.id}|${key}`);
      created++;
    }
  }
  const liveIds = new Set(live.map((e) => e.id));
  const stale = await db.notification.findMany({ where: { companyId, readAt: null, key: { startsWith: 'reminder:' } }, select: { id: true, key: true } });
  const staleIds = stale.filter((n) => !liveIds.has(n.key!.slice('reminder:'.length).replace(/:(UPCOMING|DUE_SOON|DUE_TODAY|OVERDUE)$/, ''))).map((n) => n.id);
  if (staleIds.length) await db.notification.updateMany({ where: { id: { in: staleIds } }, data: { readAt: stampFor(today) } });
  return { created, cleared: staleIds.length, active: live.length };
}

// ── Filings ────────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "… – Oct 2026" → "… – Nov 2026"; "Q3 2026" → "Q4 2026"; "– 2026" → "– 2027". */
export function nextPeriodTitle(title: string, recurrence: string): string {
  if (recurrence === 'MONTHLY') {
    return title.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\b/, (_m, mon: string, y: string) => {
      const i = MONTHS.indexOf(mon);
      return i === 11 ? `Jan ${Number(y) + 1}` : `${MONTHS[i + 1]} ${y}`;
    });
  }
  if (recurrence === 'QUARTERLY') return title.replace(/\bQ([1-4]) (\d{4})\b/, (_m, q: string, y: string) => (q === '4' ? `Q1 ${Number(y) + 1}` : `Q${Number(q) + 1} ${y}`));
  if (recurrence === 'ANNUAL') return title.replace(/\b(\d{4})\b(?!.*\b\d{4}\b)/, (y) => String(Number(y) + 1));
  return title;
}

export async function listFilings(companyId: string, filter: { status?: string; category?: string }) {
  const rows = await prisma.complianceItem.findMany({
    where: { companyId, ...(filter.status && { status: filter.status }), ...(filter.category && { category: filter.category }) },
    orderBy: { dueDate: 'desc' }, include: { document: { select: { id: true, title: true } } },
  });
  return rows.map((c) => ({ id: c.id, title: c.title, category: c.category, kind: c.kind, authority: c.authority, dueDate: toIsoDay(c.dueDate), completedOn: day(c.completedOn), status: c.status, recurrence: c.recurrence, confirmationRef: c.confirmationRef, document: c.document }));
}

export async function getFiling(companyId: string, id: string, today: string) {
  const c = await prisma.complianceItem.findFirst({ where: { id, companyId }, include: { document: { select: { id: true, title: true } } } });
  if (!c) throw AppError.notFound('Compliance item not found');
  const [people, next, previous] = await Promise.all([
    peopleMap(prisma, companyId),
    c.nextItemId ? prisma.complianceItem.findUnique({ where: { id: c.nextItemId }, select: { id: true, title: true, dueDate: true, status: true } }) : null,
    prisma.complianceItem.findFirst({ where: { companyId, nextItemId: id }, select: { id: true, title: true, dueDate: true, completedOn: true, confirmationRef: true } }),
  ]);
  const due = toIsoDay(c.dueDate);
  const w = REMINDER_WINDOWS[c.kind] ?? REMINDER_WINDOWS.FILING!;
  return {
    id: c.id, title: c.title, category: c.category, kind: c.kind, authority: c.authority, description: c.description, dueDate: due,
    daysUntil: daysBetween(today, due), stage: c.status === 'UPCOMING' ? reminderStage(due, today, w.lead, w.soon) : 'DONE',
    status: c.status, recurrence: c.recurrence, rule: c.rule, completedOn: day(c.completedOn), completedBy: ref(people, c.completedById),
    confirmationRef: c.confirmationRef, notes: c.notes, document: c.document,
    next: next ? { ...next, dueDate: toIsoDay(next.dueDate) } : null,
    previous: previous ? { ...previous, dueDate: toIsoDay(previous.dueDate), completedOn: day(previous.completedOn) } : null,
  };
}

export async function createFiling(ctx: AccountingContext, input: z.infer<typeof complianceCreateSchema>) {
  const c = await prisma.complianceItem.create({
    data: {
      companyId: ctx.companyId, title: input.title, category: input.category, authority: input.authority, description: input.description ?? null,
      dueDate: fromIsoDay(rollToBusinessDay(input.dueDate)), recurrence: input.recurrence, rule: input.rule ?? null, documentId: input.documentId ?? null,
      kind: ['PERMIT', 'INSURANCE', 'LICENSE'].includes(input.category) ? 'RENEWAL' : 'FILING', status: 'UPCOMING',
    },
  });
  await audit(prisma, ctx, { action: 'CREATE', entityType: 'ComplianceItem', entityId: c.id, summary: `Added compliance deadline: ${input.title}` });
  await syncReminders(prisma, ctx.companyId, ctx.businessDate);
  return c;
}

/**
 * Marks a filing done with its confirmation number, then schedules the next occurrence on the
 * filing rule (rolled to a business day). Its reminders stop.
 */
export async function completeFiling(ctx: AccountingContext, id: string, input: z.infer<typeof complianceCompleteSchema>) {
  const result = await prisma.$transaction(async (tx) => {
    const c = await tx.complianceItem.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!c) throw AppError.notFound('Compliance item not found');
    if (c.status !== 'UPCOMING') throw conflict(`Already ${c.status.toLowerCase()}`);
    if (input.completedOn > ctx.businessDate) throw AppError.badRequest('Completion date can’t be in the future');
    const who = await requireActiveEmployee(tx, ctx.companyId, input.completedById, 'Completed by');
    if (input.documentId && !(await tx.document.findFirst({ where: { id: input.documentId, companyId: ctx.companyId } }))) throw AppError.badRequest('Document not found');
    let nextItemId: string | null = null;
    if (c.recurrence && c.recurrence !== 'ONE_TIME') {
      const due = toIsoDay(c.dueDate);
      const nextDue = c.rule ? nextFilingDue(c.rule, due) : rollToBusinessDay(nextByRecurrence(c.recurrence, due)!);
      const title = nextPeriodTitle(c.title, c.recurrence);
      const existing = await tx.complianceItem.findFirst({ where: { companyId: ctx.companyId, title, status: 'UPCOMING' } });
      nextItemId = existing?.id ?? (await tx.complianceItem.create({
        data: {
          companyId: ctx.companyId, title, category: c.category, kind: c.kind, authority: c.authority, description: null,
          dueDate: fromIsoDay(nextDue), recurrence: c.recurrence, rule: c.rule, status: 'UPCOMING',
        },
      })).id;
    }
    const done = await tx.complianceItem.update({
      where: { id },
      data: {
        status: 'COMPLETED', completedOn: fromIsoDay(input.completedOn), completedById: who.id, confirmationRef: input.confirmationRef ?? null,
        notes: input.notes ?? null, ...(input.documentId && { documentId: input.documentId }), nextItemId,
      },
    });
    await audit(tx, ctx, { action: 'UPDATE', entityType: 'ComplianceItem', entityId: id, summary: `${who.firstName} marked "${c.title}" filed${input.confirmationRef ? ` (conf. ${input.confirmationRef})` : ''}` });
    return done;
  });
  await syncReminders(prisma, ctx.companyId, ctx.businessDate);
  return result;
}
