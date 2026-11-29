/**
 * Chunk 8 seed: SOPs, checklists and logs, tasks, daily reports, incidents, legal and regulatory
 * records, inspections, insurance, contract details, and the reminders they generate.
 */
import type { Prisma } from '@prisma/client';
import { syncReminders, nextPeriodTitle } from '../../services/compliance/calendar';
import { shiftLeads } from '../../services/operations/checklists';
import { isOutOfRange } from '../../services/operations/checklistMath';
import { AS_OF } from './constants';
import { addDays, type IsoDay } from './dates';
import type { IdMaps } from './index';
import { CONTRACT_DETAILS, INSPECTION_SEEDS, LEGAL_RECORD_SEEDS, NEW_CONTRACTS, NEW_DOCUMENTS, POLICY_SEEDS } from './legalContent';
import { CHECKLIST_TEMPLATES, DAILY_NOTES, INCIDENT_SEEDS, TASK_SEEDS } from './opsContent';
import { Random } from './random';
import { SOP_SEEDS, type SopSeed } from './sopContent';

type Tx = Prisma.TransactionClient;

const noon = (day: string) => new Date(`${day}T12:00:00.000Z`);
/** Local Dallas time (CST in Nov–Mar, CDT otherwise) to a UTC timestamp. */
function local(day: string, hhmm: string) {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const [h, min] = hhmm.split(':').map(Number) as [number, number];
  const offset = m >= 4 && m <= 10 ? 5 : m === 3 ? (d >= 9 ? 5 : 6) : m === 11 ? (d >= 2 ? 6 : 5) : 6;
  return new Date(Date.UTC(y, m - 1, d, h + offset, min));
}
const plusMinutes = (t: Date, n: number) => new Date(t.getTime() + n * 60_000);

const addMonths = (day: IsoDay, n: number): IsoDay => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

function revisionContent(sop: SopSeed, rev: number) {
  const has = (x: { since?: number }) => (x.since ?? 1) <= rev;
  return {
    purpose: sop.revisions.find((r) => r.revision === rev)?.purpose ?? sop.purpose,
    scope: sop.scope,
    responsibilities: JSON.stringify(sop.responsibilities.filter(has).map(({ role, duty }) => ({ role, duty }))),
    materials: JSON.stringify(sop.materials.filter(has).map((m) => m.item)),
    steps: JSON.stringify(sop.steps.filter(has).map(({ text, note }) => ({ text, ...(note && { note }) }))),
  };
}

export async function insertOperationsCompliance(tx: Tx, companyId: string, ids: IdMaps) {
  const emp = (n: string) => {
    const id = ids.employees.get(n);
    if (!id) throw new Error(`Unknown employee ${n}`);
    return id;
  };
  const asset = (tag: string) => {
    const id = ids.assets.get(tag);
    if (!id) throw new Error(`Unknown asset ${tag}`);
    return id;
  };

  // ── Documents ──
  for (const d of NEW_DOCUMENTS) {
    await tx.document.create({
      data: {
        companyId, title: d.title, category: d.category, documentType: d.documentType ?? null, description: d.description, fileName: d.fileName,
        mimeType: 'application/pdf', sizeBytes: 18_000 + d.body.length * 9, storageKey: `documents/${d.fileName}`, body: d.body,
        issuedAt: noon(d.issuedAt), expiresAt: d.expiresAt ? noon(d.expiresAt) : null, uploadedById: ids.users.owner,
        vendorId: d.title.startsWith('Workers’') ? ids.vendors.get('insurance')! : null,
      },
    });
  }
  const docs = new Map((await tx.document.findMany({ where: { companyId }, select: { id: true, title: true } })).map((d) => [d.title, d.id]));
  const doc = (title?: string) => {
    if (!title) return null;
    const id = docs.get(title);
    if (!id) throw new Error(`Unknown document ${title}`);
    return id;
  };

  // ── Legal & regulatory records ──
  const recordIds = new Map<string, string>();
  for (const r of LEGAL_RECORD_SEEDS) {
    const created = await tx.legalRecord.create({
      data: {
        companyId, kind: r.kind, type: r.type, title: r.title, issuer: r.issuer, referenceNumber: r.referenceNumber ?? null, holder: r.holder ?? null,
        employeeId: r.employee ? emp(r.employee) : null, issuedOn: r.issuedOn ? noon(r.issuedOn) : null, effectiveOn: r.effectiveOn ? noon(r.effectiveOn) : r.issuedOn ? noon(r.issuedOn) : null,
        expiresOn: r.expiresOn ? noon(r.expiresOn) : null, renewalCadence: r.renewalCadence ?? null, renewalLeadDays: r.renewalLeadDays ?? 60,
        status: r.status ?? 'ACTIVE', details: JSON.stringify((r.details ?? []).map(([label, value]) => ({ label, value }))), summary: r.summary ?? null,
        documentId: doc(r.document), renewedFromId: r.renewedFrom ? recordIds.get(r.renewedFrom) ?? null : null,
      },
    });
    recordIds.set(r.title, created.id);
  }

  for (const [i, s] of INSPECTION_SEEDS.entries()) {
    await tx.regulatoryInspection.create({
      data: {
        companyId, number: `INS-${1001 + i}`, date: noon(s.date), authority: s.authority, type: s.type, inspector: s.inspector, score: s.score ?? null, result: s.result,
        violations: JSON.stringify(s.violations), notes: s.notes, nextExpected: s.nextExpected ? noon(s.nextExpected) : null,
        legalRecordId: s.permit ? recordIds.get(s.permit)! : null, documentId: doc(s.document),
      },
    });
  }

  // ── Contracts: details on the procurement contracts, plus agreements with non-vendors ──
  const vendorNames = new Map((await tx.vendor.findMany({ where: { companyId }, select: { id: true, name: true } })).map((v) => [v.id, v.name]));
  for (const c of await tx.vendorContract.findMany({ where: { companyId } })) {
    const d = CONTRACT_DETAILS[c.title];
    const party = c.vendorId ? vendorNames.get(c.vendorId)! : c.counterparty;
    await tx.vendorContract.update({
      where: { id: c.id },
      data: {
        counterparty: party, parties: d?.parties ?? `Ember & Oak Coffee Co., LLC and ${party}`, paymentTerms: d?.paymentTerms ?? null, noticeDays: d?.noticeDays ?? null,
        renewalDate: d?.renewalDate ? noon(d.renewalDate) : null, totalValueCents: d?.totalValueCents ?? null, documentId: doc(d?.document),
      },
    });
  }
  for (const c of NEW_CONTRACTS) {
    await tx.vendorContract.create({
      data: {
        companyId, vendorId: c.vendor ? ids.vendors.get(c.vendor)! : null, counterparty: c.counterparty, parties: `Ember & Oak Coffee Co., LLC and ${c.counterparty}`,
        title: c.title, type: c.type, startDate: noon(c.startDate), endDate: c.endDate ? noon(c.endDate) : null, renewalDate: c.renewalDate ? noon(c.renewalDate) : null,
        noticeDays: c.noticeDays ?? null, autoRenew: c.autoRenew, annualValueCents: c.annualValueCents ?? null, totalValueCents: c.totalValueCents ?? null,
        paymentTerms: c.paymentTerms, terms: c.terms, status: c.endDate && c.endDate < AS_OF ? 'EXPIRED' : 'ACTIVE', documentId: doc(c.document),
      },
    });
  }
  const contracts = await tx.vendorContract.findMany({ where: { companyId }, orderBy: [{ startDate: 'asc' }, { title: 'asc' }] });
  for (const [i, c] of contracts.entries()) await tx.vendorContract.update({ where: { id: c.id }, data: { contractNumber: `CT-${String(i + 1).padStart(3, '0')}` } });
  const insuranceContract = contracts.find((c) => c.vendorId === ids.vendors.get('insurance'));

  // ── Insurance ──
  const policyIds = new Map<string, string>();
  for (const p of POLICY_SEEDS) {
    const created = await tx.insurancePolicy.create({
      data: {
        companyId, policyNumber: p.policyNumber, carrierVendorId: ids.vendors.get('insurance')!, contractId: insuranceContract?.id ?? null, type: p.type, title: p.title,
        effectiveOn: noon(p.effectiveOn), expiresOn: noon(p.expiresOn), premiumCents: p.premiumCents, deductibleCents: p.deductibleCents,
        coverages: JSON.stringify(p.coverages.map(([label, limitCents, note]) => ({ label, limitCents, ...(note && { note }) }))), status: p.status, notes: p.notes ?? null,
        documentId: doc(p.document ?? (p.type === 'WORKERS_COMP' && p.effectiveOn.startsWith('2026') ? 'Workers’ Compensation Policy 2026' : undefined)),
        renewedFromId: p.renewedFrom ? policyIds.get(p.renewedFrom) ?? null : null,
      },
    });
    policyIds.set(p.policyNumber, created.id);
  }

  // ── SOPs ──
  const sopIds = new Map<string, string>();
  const deptRows = await tx.department.findMany({ where: { companyId } });
  const deptCount = new Map<string, number>();
  for (const s of SOP_SEEDS) {
    const n = (deptCount.get(s.department) ?? 0) + 1;
    deptCount.set(s.department, n);
    const approved = s.revisions.filter((r) => r.status === 'APPROVED');
    const current = approved.at(-1);
    const pending = s.revisions.find((r) => r.status !== 'APPROVED');
    const sop = await tx.sop.create({
      data: {
        companyId, docNumber: `SOP-${s.department}-${String(n).padStart(3, '0')}`, title: s.title, departmentId: deptRows.find((d) => d.code === s.department)!.id,
        ownerId: emp(s.owner), status: current ? 'APPROVED' : pending?.status === 'IN_REVIEW' ? 'IN_REVIEW' : 'DRAFT', reviewIntervalMonths: s.reviewIntervalMonths,
        nextReviewOn: current ? noon(s.nextReviewOn ?? addMonths(current.effectiveOn!, s.reviewIntervalMonths)) : null,
        createdAt: local(s.revisions[0]!.effectiveOn ?? addDays(AS_OF, -10), '10:00'),
      },
    });
    sopIds.set(s.key, sop.id);
    let currentId: string | null = null;
    for (const r of s.revisions) {
      const effective = r.effectiveOn;
      const approvedOn = effective ? addDays(effective, -2) : null;
      const submitted = r.submittedOn ?? (effective ? addDays(effective, -6) : null);
      const created = local(submitted ? addDays(submitted, -3) : addDays(AS_OF, -12), '15:00');
      const status = r.status === 'APPROVED' ? (r === current ? 'APPROVED' : 'SUPERSEDED') : r.status;
      const rev = await tx.sopRevision.create({
        data: {
          sopId: sop.id, revision: r.revision, status, authorId: emp(r.author), changeSummary: r.changeSummary, ...revisionContent(s, r.revision),
          submittedOn: submitted ? noon(submitted) : null, reviewedById: r.approver ? emp(r.approver) : null,
          approvedById: r.approver ? emp(r.approver) : null, approvedOn: approvedOn ? noon(approvedOn) : null, effectiveOn: effective ? noon(effective) : null,
          createdAt: created, updatedAt: approvedOn ? local(approvedOn, '16:00') : local(submitted ?? addDays(AS_OF, -5), '16:00'),
        },
      });
      if (r === current) currentId = rev.id;
    }
    if (currentId) await tx.sop.update({ where: { id: sop.id }, data: { currentRevisionId: currentId } });
  }

  // ── Checklist templates ──
  const templates: Array<{ id: string; key: string; kind: string; frequency: string; items: Array<{ id: string; label: string; inputType: string; required: boolean; minValue: number | null; maxValue: number | null; unit: string | null; assetTag: string | null }> }> = [];
  for (const [pos, t] of CHECKLIST_TEMPLATES.entries()) {
    const created = await tx.checklistTemplate.create({
      data: {
        companyId, key: t.key, name: t.name, kind: t.kind, frequency: t.frequency, sopId: t.sop ? sopIds.get(t.sop)! : null, position: pos,
        items: {
          create: t.items.map((i, idx) => ({
            position: idx, label: i.label, required: i.required ?? true, inputType: i.inputType ?? 'CHECK', minValue: i.min ?? null, maxValue: i.max ?? null,
            unit: i.unit ?? null, assetId: i.asset ? asset(i.asset) : null,
          })),
        },
      },
      include: { items: { orderBy: { position: 'asc' } } },
    });
    templates.push({ id: created.id, key: t.key, kind: t.kind, frequency: t.frequency, items: created.items.map((i, idx) => ({ ...i, assetTag: t.items[idx]!.asset ?? null })) });
  }

  // ── Checklist runs, Nov 1–27 (open days only) ──
  const gasket = await tx.maintenanceTask.findFirst({ where: { companyId, title: 'Replace worn door gasket on bar refrigerator' } });
  const openDays = (await tx.dailySales.findMany({ where: { companyId, date: { gte: noon('2026-11-01'), lte: noon(AS_OF) } }, orderBy: { date: 'asc' } })).map((d) => d.date.toISOString().slice(0, 10));
  const rng = new Random(808);
  const OPENERS = ['EO-1003', 'EO-1004', 'EO-1003', 'EO-1005', 'EO-1002', 'EO-1003', 'EO-1006'];
  const CLOSERS = ['EO-1006', 'EO-1008', 'EO-1003', 'EO-1004', 'EO-1005', 'EO-1008', 'EO-1003'];
  const rf003 = (day: string, pm: boolean): number | null => {
    if (day === '2026-11-06' && pm) return 43;
    if (day === '2026-11-14' && pm) return 42;
    if (day >= '2026-11-20') return day === '2026-11-22' && !pm ? 41 : pm ? 43 : 42;
    return Math.round(rng.between(37, 40));
  };
  for (const [di, day] of openDays.entries()) {
    const leads = await shiftLeads(tx, companyId, day);
    const opener = leads.opener ?? emp(OPENERS[di % OPENERS.length]!);
    const closer = leads.closer ?? emp(CLOSERS[di % CLOSERS.length]!);
    const isToday = day === AS_OF;
    const monday = new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
    for (const t of templates) {
      if (t.frequency === 'WEEKLY' && !monday) continue;
      const assignee = t.kind === 'CLOSING' || t.kind === 'CLEANING' ? closer : opener;
      const missed = (t.key === 'closing' && day === '2026-11-23') || (t.key === 'daily-clean' && day === '2026-11-25');
      // Times of day by checklist.
      const start = { opening: '05:50', closing: '19:35', 'daily-clean': '07:10', 'weekly-deep': '14:00', temps: '06:15' }[t.key]!;
      let clock = local(day, start);
      const results: Array<{ itemId: string; done: boolean; value: number | null; note: string | null; outOfRange: boolean; completedById: string | null; completedAt: Date | null; maintenanceTaskId: string | null }> = [];
      for (const [idx, item] of t.items.entries()) {
        const pm = item.label.startsWith('PM');
        let at: Date;
        if (t.key === 'temps') at = local(day, pm ? '14:30' : '06:15');
        else if (t.key === 'daily-clean') at = local(day, ['07:10', '11:40', '15:20', '11:05', '09:30', '13:15', '16:10', '11:00'][idx]!);
        else { clock = plusMinutes(clock, rng.int(2, 6)); at = clock; }
        at = plusMinutes(at, rng.int(0, 9));
        // Today: only the morning has happened.
        const happened = !isToday || (t.key === 'opening') || (t.key === 'temps' && !pm && !item.label.startsWith('Ice') && !item.label.startsWith('Water')) || (t.key === 'daily-clean' && [0, 3, 4].includes(idx));
        const skipped = missed && ((t.key === 'closing' && item.label.startsWith('Espresso group heads')) || (t.key === 'daily-clean' && (idx === 2 || idx === 7)));
        if (!happened || skipped) {
          results.push({ itemId: item.id, done: false, value: null, note: null, outOfRange: false, completedById: null, completedAt: null, maintenanceTaskId: null });
          continue;
        }
        let value: number | null = null;
        if (item.inputType === 'TEMPERATURE' || item.inputType === 'NUMBER') {
          if (item.assetTag === 'RF-003') value = rf003(day, pm);
          else if (item.assetTag === 'RF-004') value = Math.round(rng.between(-4, -1));
          else if (item.assetTag === 'DW-001') value = Math.round(rng.between(181, 187));
          else if (item.unit === 'ppm') value = [200, 250, 300][rng.int(0, 2)]!;
          else value = Math.round(rng.between(35, 39));
        }
        const out = value !== null && isOutOfRange(item, value);
        const note =
          out ? (day === '2026-11-06' ? 'Dairy moved to RF-001; two opened quarts discarded. Maintenance requested (INC-1006).' : 'Dairy kept in RF-001/RF-002; gasket on back-order.')
          : item.inputType === 'TEXT' ? 'All done; hood filter #3 is warping and should be replaced.' : null;
        results.push({
          itemId: item.id, done: true, value, note, outOfRange: out, completedById: t.key === 'temps' && pm ? closer : assignee, completedAt: at,
          maintenanceTaskId: out && item.assetTag === 'RF-003' ? gasket?.id ?? null : null,
        });
      }
      const allDone = results.every((r, i) => r.done || !t.items[i]!.required);
      const complete = allDone && !missed && !(isToday && t.key !== 'opening');
      const last = results.reduce<Date | null>((m, r) => (r.completedAt && (!m || r.completedAt > m) ? r.completedAt : m), null);
      await tx.checklistRun.create({
        data: {
          companyId, templateId: t.id, date: noon(day), assignedToId: assignee, status: complete ? 'COMPLETED' : day < AS_OF ? 'MISSED' : 'OPEN',
          completedById: complete ? (t.key === 'temps' ? closer : assignee) : null, completedAt: complete ? plusMinutes(last!, 3) : null,
          createdAt: local(day, '05:30'), items: { create: results },
        },
      });
    }
  }

  // ── Incidents and their follow-up tasks ──
  const taskSeeds = [...TASK_SEEDS];
  let taskNo = 1001;
  const createTask = async (t: (typeof TASK_SEEDS)[number], source = 'MANUAL', sourceId: string | null = null) => {
    const created = await tx.opsTask.create({
      data: {
        companyId, number: `OT-${taskNo++}`, title: t.title, description: t.description ?? null, assignedToId: t.assignee ? emp(t.assignee) : null,
        createdById: emp(t.createdBy), dueDate: noon(t.due), priority: t.priority, status: t.status,
        startedAt: t.startedOn ? local(t.startedOn, '09:00') : t.status === 'DONE' ? local(t.completedOn!, '08:30') : null,
        completedById: t.completedBy ? emp(t.completedBy) : null, completedAt: t.completedOn ? local(t.completedOn, '15:40') : null,
        completionNote: t.note ?? null, source, sourceId, createdAt: local(t.createdOn, '10:15'),
      },
    });
    return created.id;
  };
  // Manual tasks first, in creation order.
  for (const t of taskSeeds.sort((a, b) => a.createdOn.localeCompare(b.createdOn))) await createTask(t);
  for (const [i, s] of INCIDENT_SEEDS.entries()) {
    const occurredAt = local(s.occurredAt.slice(0, 10), s.occurredAt.slice(11));
    const maint = s.maintenance ? await tx.maintenanceTask.findFirst({ where: { companyId, title: s.maintenance } }) : null;
    const incident = await tx.incident.create({
      data: {
        companyId, number: `INC-${1001 + i}`, occurredAt, reportedOn: noon(s.occurredAt.slice(0, 10)), category: s.category, severity: s.severity, title: s.title,
        location: s.location, description: s.description, immediateAction: s.immediateAction, rootCause: s.rootCause ?? null, correctiveAction: s.correctiveAction ?? null,
        followUpRequired: s.followUp?.text ?? null, followUpDue: s.followUp ? noon(s.followUp.due) : null, status: s.status, reportedById: emp(s.reportedBy),
        closedById: s.closedBy ? emp(s.closedBy) : null, closedOn: s.closedOn ? noon(s.closedOn) : null, assetId: s.asset ? asset(s.asset) : null,
        maintenanceTaskId: maint?.id ?? null, insuranceNotified: s.insuranceNotified ?? false, createdAt: plusMinutes(occurredAt, 25),
        people: { create: s.people.map((p) => ({ employeeId: p.employee ? emp(p.employee) : null, name: p.employee ? null : p.name ?? null, role: p.role, injured: p.injured ?? false, notes: p.notes ?? null })) },
      },
    });
    if (s.followUp) {
      const f = s.followUp;
      const taskId = await createTask({
        title: `Follow-up INC-${1001 + i}: ${f.text}`.slice(0, 120), description: `From incident INC-${1001 + i} (${s.title}).`, assignee: f.assignee, createdBy: s.reportedBy,
        createdOn: s.occurredAt.slice(0, 10), due: f.due, priority: s.severity === 'LOW' ? 'MEDIUM' : 'HIGH', status: f.done ? 'DONE' : 'OPEN',
        completedOn: f.done, completedBy: f.doneBy,
      }, 'INCIDENT', incident.id);
      await tx.incident.update({ where: { id: incident.id }, data: { followUpTaskId: taskId } });
    }
  }

  // ── Daily reports ──
  for (const [day, n] of Object.entries(DAILY_NOTES)) {
    await tx.dailyReport.create({ data: { companyId, date: noon(day), managerId: emp(n.manager), notes: n.notes, issues: n.issues ?? null, submittedAt: local(day, '20:40') } });
  }

  // ── Compliance: link filed items to the next period's item ──
  const items = await tx.complianceItem.findMany({ where: { companyId } });
  for (const c of items.filter((x) => x.status === 'COMPLETED' && x.recurrence && x.recurrence !== 'ONE_TIME')) {
    const next = items.find((x) => x.title === nextPeriodTitle(c.title, c.recurrence!));
    if (next) await tx.complianceItem.update({ where: { id: c.id }, data: { nextItemId: next.id } });
  }

  // ── Reminders as of the business date ──
  await syncReminders(tx, companyId, AS_OF);
}
