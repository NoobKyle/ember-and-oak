import type { checklistItemUpdateSchema } from '@ember/shared';
import type { z } from 'zod';
import { prisma } from '../../database/client';
import { AppError } from '../../utils/AppError';
import { addDays, fromIsoDay, toIsoDay } from '../../utils/dates';
import { audit, conflict, type AccountingContext, type Db } from '../accounting/context';
import { createMaintenance } from '../assets/maintenance';
import { completion, isItemDone, isOutOfRange, runsOn, runStatus } from './checklistMath';
import { peopleMap, ref, requireActiveEmployee } from './people';

/** The business date plus the current time of day, so records made "today" sort and display sensibly. */
export const stampFor = (businessDate: string, now = new Date()) => new Date(`${businessDate}T${now.toISOString().slice(11)}`);

const day = (d: Date) => toIsoDay(d);

/** Who opened and who closed on a date, from the schedule. */
export async function shiftLeads(db: Db, companyId: string, date: string) {
  const shifts = await db.shift.findMany({ where: { companyId, date: fromIsoDay(date) }, orderBy: { startMinute: 'asc' } });
  if (!shifts.length) return { opener: null, closer: null };
  const closer = [...shifts].sort((a, b) => b.endMinute - a.endMinute)[0]!;
  return { opener: shifts[0]!.employeeId, closer: closer.employeeId };
}

/**
 * Creates the day's checklist runs (daily templates, plus weekly ones on Mondays) and marks
 * earlier unfinished runs as missed. Safe to call repeatedly.
 */
export async function ensureRuns(db: Db, companyId: string, date: string, today: string) {
  if (date > today) return;
  // Past days the cafe was closed (no sales recorded) get no checklists.
  if (date < today && !(await db.dailySales.findUnique({ where: { companyId_date: { companyId, date: fromIsoDay(date) } } }))) return;
  await db.checklistRun.updateMany({ where: { companyId, status: 'OPEN', date: { lt: fromIsoDay(today) } }, data: { status: 'MISSED' } });
  const templates = await db.checklistTemplate.findMany({ where: { companyId, active: true }, include: { items: true, runs: { where: { date: fromIsoDay(date) } } } });
  const missing = templates.filter((t) => runsOn(t.frequency, date) && t.runs.length === 0);
  if (!missing.length) return;
  const leads = await shiftLeads(db, companyId, date);
  for (const t of missing) {
    const assignee = t.kind === 'CLOSING' || t.kind === 'CLEANING' ? leads.closer : leads.opener;
    await db.checklistRun.create({
      data: {
        companyId, templateId: t.id, date: fromIsoDay(date), assignedToId: assignee, status: date < today ? 'MISSED' : 'OPEN',
        items: { create: t.items.map((i) => ({ itemId: i.id })) },
      },
    });
  }
}

const runInclude = {
  template: { include: { items: { orderBy: { position: 'asc' as const }, include: { asset: { select: { id: true, assetTag: true, name: true } } } } } },
  items: true,
};

type RunWithItems = Awaited<ReturnType<typeof loadRun>>;
async function loadRun(db: Db, companyId: string, id: string) {
  const run = await db.checklistRun.findFirst({ where: { id, companyId }, include: runInclude });
  if (!run) throw AppError.notFound('Checklist not found');
  return run;
}

function progress(run: RunWithItems) {
  const results = new Map(run.items.map((r) => [r.itemId, r]));
  return completion(run.template.items.map((i) => {
    const r = results.get(i.id);
    return { rule: i, result: { done: r?.done ?? false, value: r?.value ?? null } };
  }));
}

export async function listRuns(companyId: string, date: string, today: string) {
  await ensureRuns(prisma, companyId, date, today);
  const [runs, people] = await Promise.all([
    prisma.checklistRun.findMany({ where: { companyId, date: fromIsoDay(date) }, include: runInclude, orderBy: { template: { position: 'asc' } } }),
    peopleMap(prisma, companyId),
  ]);
  return runs.map((r) => ({
    id: r.id, date: day(r.date), status: runStatus({ date: day(r.date), completedAt: r.completedAt?.toISOString() ?? null }, today),
    template: { id: r.template.id, name: r.template.name, kind: r.template.kind, frequency: r.template.frequency },
    assignedTo: ref(people, r.assignedToId), completedBy: ref(people, r.completedById), completedAt: r.completedAt?.toISOString() ?? null,
    progress: progress(r),
  }));
}

export async function getRun(companyId: string, id: string, today: string) {
  const [run, people] = await Promise.all([loadRun(prisma, companyId, id), peopleMap(prisma, companyId)]);
  const results = new Map(run.items.map((r) => [r.itemId, r]));
  const date = day(run.date);
  const status = runStatus({ date, completedAt: run.completedAt?.toISOString() ?? null }, today);
  const sop = run.template.sopId ? await prisma.sop.findUnique({ where: { id: run.template.sopId }, select: { id: true, docNumber: true, title: true } }) : null;
  return {
    id: run.id, date, status, editable: status === 'OPEN' && date === today, notes: run.notes,
    template: { id: run.template.id, name: run.template.name, kind: run.template.kind, frequency: run.template.frequency, sop },
    assignedTo: ref(people, run.assignedToId), completedBy: ref(people, run.completedById), completedAt: run.completedAt?.toISOString() ?? null,
    progress: progress(run),
    items: run.template.items.map((i) => {
      const r = results.get(i.id);
      return {
        id: i.id, label: i.label, required: i.required, inputType: i.inputType, minValue: i.minValue, maxValue: i.maxValue, unit: i.unit, asset: i.asset,
        done: r ? isItemDone(i, { done: r.done, value: r.value }) : false, value: r?.value ?? null, note: r?.note ?? null,
        outOfRange: r?.outOfRange ?? false, completedBy: ref(people, r?.completedById), completedAt: r?.completedAt?.toISOString() ?? null,
        maintenanceTaskId: r?.maintenanceTaskId ?? null,
      };
    }),
  };
}

function assertEditable(run: { date: Date; status: string; completedAt: Date | null }, today: string) {
  const date = day(run.date);
  if (run.completedAt) throw conflict('This checklist is already complete');
  if (date < today) throw conflict(`The ${date} checklist was missed and is now locked`);
  if (date > today) throw conflict('You can’t complete a future checklist');
}

/** Checks off an item or records a reading. Who and when are recorded on every change. */
export async function updateRunItem(ctx: AccountingContext, runId: string, itemId: string, input: z.infer<typeof checklistItemUpdateSchema>) {
  const run = await loadRun(prisma, ctx.companyId, runId);
  assertEditable(run, ctx.businessDate);
  const rule = run.template.items.find((i) => i.id === itemId);
  if (!rule) throw AppError.notFound('Item not on this checklist');
  const who = await requireActiveEmployee(prisma, ctx.companyId, input.completedById, 'Completed by');
  const reading = rule.inputType === 'TEMPERATURE' || rule.inputType === 'NUMBER';
  if (reading && input.done && (input.value === null || input.value === undefined)) throw AppError.badRequest('Enter the reading');
  const value = reading ? input.value ?? null : null;
  const done = reading ? value !== null : Boolean(input.done);
  const outOfRange = reading && isOutOfRange(rule, value);
  if (outOfRange && !input.note) throw AppError.badRequest(`Reading is outside ${rule.minValue ?? '–'}–${rule.maxValue ?? '–'}${rule.unit ?? ''}; note the action taken`);
  const data = {
    done, value, note: input.note ?? null, outOfRange,
    completedById: done ? who.id : null, completedAt: done ? stampFor(ctx.businessDate) : null,
  };
  await prisma.checklistRunItem.upsert({ where: { runId_itemId: { runId, itemId } }, create: { runId, itemId, ...data }, update: data });
  return getRun(ctx.companyId, runId, ctx.businessDate);
}

export async function completeRun(ctx: AccountingContext, runId: string, input: { completedById: string; notes?: string | null }) {
  const run = await loadRun(prisma, ctx.companyId, runId);
  assertEditable(run, ctx.businessDate);
  const p = progress(run);
  if (!p.canComplete) throw conflict(`${p.required - p.doneRequired} required item${p.required - p.doneRequired === 1 ? '' : 's'} still open`);
  const who = await requireActiveEmployee(prisma, ctx.companyId, input.completedById, 'Completed by');
  await prisma.checklistRun.update({ where: { id: runId }, data: { status: 'COMPLETED', completedById: who.id, completedAt: stampFor(ctx.businessDate), notes: input.notes ?? null } });
  await audit(prisma, ctx, { action: 'UPDATE', entityType: 'ChecklistRun', entityId: runId, summary: `${who.firstName} completed ${run.template.name} for ${day(run.date)}` });
  return getRun(ctx.companyId, runId, ctx.businessDate);
}

/** An out-of-range reading on a piece of equipment opens a repair request linked to the reading. */
export async function raiseMaintenanceFromItem(ctx: AccountingContext, runId: string, itemId: string, input: { reportedById: string; note?: string | null }) {
  const run = await loadRun(prisma, ctx.companyId, runId);
  const rule = run.template.items.find((i) => i.id === itemId);
  const result = run.items.find((r) => r.itemId === itemId);
  if (!rule || !result) throw AppError.notFound('Item not on this checklist');
  if (!result.outOfRange) throw conflict('Only out-of-range readings raise a maintenance request');
  if (!rule.assetId || !rule.asset) throw conflict('This item is not linked to a piece of equipment');
  if (result.maintenanceTaskId) throw conflict('A maintenance request is already open for this reading');
  const task = await createMaintenance(ctx, {
    type: 'REPAIR', title: `Out-of-range reading: ${rule.asset.name}`, priority: 'HIGH', dueDate: addDays(ctx.businessDate, 1),
    description: `${rule.label} read ${result.value}${rule.unit ?? ''} on ${day(run.date)} (limit ${rule.minValue ?? '–'}–${rule.maxValue ?? '–'}${rule.unit ?? ''}). ${input.note ?? result.note ?? ''}`.trim(),
    assetId: rule.assetId, requestedById: input.reportedById, assetDown: false,
  });
  await prisma.checklistRunItem.update({ where: { id: result.id }, data: { maintenanceTaskId: task.id } });
  return { maintenanceTaskId: task.id };
}

/** Completion history: one row per run, plus completion rate by checklist. */
export async function checklistHistory(companyId: string, today: string, filter: { from?: string; to?: string; templateId?: string }) {
  const to = filter.to ?? today;
  const from = filter.from ?? addDays(to, -13);
  const [runs, people] = await Promise.all([
    prisma.checklistRun.findMany({
      where: { companyId, date: { gte: fromIsoDay(from), lte: fromIsoDay(to) }, ...(filter.templateId && { templateId: filter.templateId }) },
      include: runInclude, orderBy: [{ date: 'desc' }, { template: { position: 'asc' } }],
    }),
    peopleMap(prisma, companyId),
  ]);
  const rows = runs.map((r) => ({
    id: r.id, date: day(r.date), template: { id: r.template.id, name: r.template.name, kind: r.template.kind },
    status: runStatus({ date: day(r.date), completedAt: r.completedAt?.toISOString() ?? null }, today),
    assignedTo: ref(people, r.assignedToId), completedBy: ref(people, r.completedById), completedAt: r.completedAt?.toISOString() ?? null,
    progress: progress(r),
  }));
  const byTemplate = new Map<string, { id: string; name: string; kind: string; runs: number; completed: number; missed: number; outOfRange: number }>();
  for (const r of rows) {
    const t = byTemplate.get(r.template.id) ?? { ...r.template, runs: 0, completed: 0, missed: 0, outOfRange: 0 };
    t.runs++;
    if (r.status === 'COMPLETED') t.completed++;
    if (r.status === 'MISSED') t.missed++;
    t.outOfRange += r.progress.outOfRange;
    byTemplate.set(r.template.id, t);
  }
  const daily = new Map<string, { date: string; runs: number; completed: number }>();
  for (const r of rows) {
    const d = daily.get(r.date) ?? { date: r.date, runs: 0, completed: 0 };
    d.runs++;
    if (r.status === 'COMPLETED') d.completed++;
    daily.set(r.date, d);
  }
  return { from, to, runs: rows, byTemplate: [...byTemplate.values()], daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Latest temperature reading per piece of equipment from the inspection log. */
export async function equipmentStatus(companyId: string, today: string) {
  const items = await prisma.checklistTemplateItem.findMany({
    where: { template: { companyId, kind: 'EQUIPMENT_INSPECTION', active: true }, assetId: { not: null } },
    include: { asset: { select: { id: true, assetTag: true, name: true, status: true } }, results: { where: { value: { not: null } }, include: { run: { select: { date: true } } } } },
    orderBy: { position: 'asc' },
  });
  const byAsset = new Map<string, { asset: { id: string; assetTag: string; name: string; status: string }; label: string; unit: string | null; min: number | null; max: number | null; value: number | null; date: string | null; at: string | null; outOfRange: boolean; exceptions7d: number }>();
  for (const i of items) {
    const sorted = [...i.results].sort((a, b) => (b.completedAt?.getTime() ?? b.run.date.getTime()) - (a.completedAt?.getTime() ?? a.run.date.getTime()));
    const latest = sorted[0];
    const exceptions = i.results.filter((r) => r.outOfRange && day(r.run.date) > addDays(today, -7)).length;
    const prev = byAsset.get(i.assetId!);
    const at = latest?.completedAt?.toISOString() ?? null;
    if (!prev || (at && (!prev.at || at > prev.at))) {
      byAsset.set(i.assetId!, {
        asset: i.asset!, label: i.label, unit: i.unit, min: i.minValue, max: i.maxValue, value: latest?.value ?? null,
        date: latest ? day(latest.run.date) : null, at, outOfRange: latest?.outOfRange ?? false, exceptions7d: (prev?.exceptions7d ?? 0) + exceptions,
      });
    } else prev.exceptions7d += exceptions;
  }
  return [...byAsset.values()];
}
