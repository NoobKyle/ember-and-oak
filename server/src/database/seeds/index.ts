import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { assetSeeds, IN_SERVICE_DATE } from './assets';
import { buildBankStatements } from './bankStatements';
import { AS_OF } from './constants';
import * as hr from './hr';
import { HANDBOOK_BODY, JOB_DESCRIPTIONS, jobDescriptionBody, employmentAgreement, ONBOARDING_TEMPLATE } from '../../services/hr/templates';
import { BUDGET_2026, budgetLines } from './budget';
import { CHART_OF_ACCOUNTS } from './chartOfAccounts';
import { companySeed, departmentSeeds, userSeeds, type DepartmentCode, type UserKey } from './company';
import { addMonths, toDate } from './dates';
import { currentRate, employeeEmail, employeeSeeds } from './employees';
import { simulateBusiness } from './simulate';
import { customerSeeds } from './simulate/catering';
import { loanSeeds, monthlyPayment } from './simulate/loans';
import { complianceSeeds, maintenanceSeeds, periodSeeds } from './operations';
import { documentSeeds, eventSeeds, notificationSeeds } from './timeline';
import { PO_VENDORS } from './catalog';
import { insertProcurement } from './procurement';
import { insertInventory } from './inventory';
import { insertOperationsCompliance } from './operationsCompliance';
import { paymentMethodFor, vendorSeeds } from './vendors';

type Tx = Prisma.TransactionClient;

const CHUNK = 500;
/** Masked, made-up tax ID references (never real EINs). */
const fictionalTaxRef = (i: number) => `**-***${String(1000 + ((i * 7919 + 4417) % 9000)).padStart(4, '0')}`;
/** One-time or utility vendors with no W-9 on file. */
const NO_W9 = new Set(['electric', 'waterGas', 'restaurantSupply']);

async function insertMany<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await insert(rows.slice(i, i + CHUNK));
}

const optionalDate = (day?: string | null) => (day ? toDate(day) : null);

/** Deletes every row in dependency order (children before parents). */
async function clearDatabase(tx: Tx) {
  await tx.checklistRunItem.deleteMany();
  await tx.checklistRun.deleteMany();
  await tx.checklistTemplateItem.deleteMany();
  await tx.checklistTemplate.deleteMany();
  await tx.sopRevision.deleteMany();
  await tx.sop.deleteMany();
  await tx.opsTask.deleteMany();
  await tx.dailyReport.deleteMany();
  await tx.incidentPerson.deleteMany();
  await tx.incident.deleteMany();
  await tx.regulatoryInspection.deleteMany();
  await tx.legalRecord.deleteMany();
  await tx.insurancePolicy.deleteMany();
  await tx.timeEntry.deleteMany();
  await tx.shift.deleteMany();
  await tx.leaveRequest.deleteMany();
  await tx.inventoryMovement.deleteMany();
  await tx.inventoryTransaction.deleteMany();
  await tx.inventoryItem.deleteMany();
  await tx.storageLocation.deleteMany();
  await tx.assetDepreciation.deleteMany();
  await tx.invoiceMatchIssue.deleteMany();
  await tx.goodsReceiptLine.deleteMany();
  await tx.goodsReceipt.deleteMany();
  await tx.purchaseRequestLine.deleteMany();
  await tx.purchaseRequest.deleteMany();
  await tx.vendorContract.deleteMany();
  await tx.vendorNote.deleteMany();
  await tx.checklistTask.deleteMany();
  await tx.employmentEvent.deleteMany();
  await tx.employee.updateMany({ data: { managerId: null } });
  await tx.bankTransaction.deleteMany();
  await tx.bankReconciliation.deleteMany();
  await tx.budgetLine.deleteMany();
  await tx.budget.deleteMany();
  await tx.customerPayment.deleteMany();
  await tx.invoiceLine.deleteMany();
  await tx.vendorPayment.deleteMany();
  await tx.vendorBillLine.deleteMany();
  await tx.maintenanceTask.deleteMany();
  await tx.complianceItem.deleteMany();
  await tx.accountingPeriod.deleteMany();
  await tx.customerInvoice.deleteMany();
  await tx.customer.deleteMany();
  await tx.journalLine.deleteMany();
  await tx.payrollItem.deleteMany();
  await tx.loanPayment.deleteMany();
  await tx.vendorBill.deleteMany();
  await tx.purchaseOrderLine.deleteMany();
  await tx.purchaseOrder.deleteMany();
  await tx.purchaseItem.deleteMany();
  await tx.dailySales.deleteMany();
  await tx.payrollRun.deleteMany();
  await tx.journalEntry.updateMany({ data: { reversalOfId: null } });
  await tx.journalEntry.deleteMany();
  await tx.asset.deleteMany();
  await tx.loan.deleteMany();
  await tx.ledgerAccount.deleteMany();
  await tx.companyEvent.deleteMany();
  await tx.auditLog.deleteMany();
  await tx.notification.deleteMany();
  await tx.document.deleteMany();
  await tx.department.updateMany({ data: { managerId: null } });
  await tx.employee.deleteMany();
  await tx.department.deleteMany();
  await tx.vendor.deleteMany();
  await tx.user.deleteMany();
  await tx.company.deleteMany();
}

export interface SeedSummary {
  [table: string]: number;
}

/**
 * Idempotent seed: wipes all data, runs the deterministic 18-month business
 * simulation, and inserts the result. Running it again yields the same data.
 */
export async function runSeed(prisma: PrismaClient): Promise<SeedSummary> {
  const sim = simulateBusiness(); // pure; fails fast before touching the database

  // One transaction: a failed insert leaves the previous data intact.
  await prisma.$transaction(
    async (tx) => {
      await clearDatabase(tx);
      const { id: companyId } = await tx.company.create({ data: companySeed });

      const ids = await insertReferenceData(tx, companyId);
      const { lineIds, runIdByPeriod, bills } = await insertLedger(tx, companyId, sim, ids);
      await insertTimeline(tx, companyId, ids);
      await insertOperations(tx, companyId, sim, ids);
      await insertFinance(tx, companyId, sim, ids, lineIds);
      await insertHr(tx, companyId, sim, ids, runIdByPeriod);
      await insertProcurement(tx, companyId, ids, bills);
      await insertInventory(tx, companyId, ids, sim, bills);
      await insertOperationsCompliance(tx, companyId, ids);
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  return summarize(prisma);
}

export interface IdMaps {
  users: Record<UserKey, string>;
  departments: Record<DepartmentCode, string>;
  employees: Map<string, string>;
  vendors: Map<string, string>;
  accounts: Map<string, string>;
  loans: Map<string, string>;
  assets: Map<string, string>;
}

async function insertReferenceData(tx: Tx, companyId: string): Promise<IdMaps> {
  const users = {} as Record<UserKey, string>;
  for (const { key, ...data } of userSeeds) {
    users[key] = (await tx.user.create({ data: { ...data, companyId, lastLoginAt: key === 'bookkeeper' ? toDate('2026-11-20') : toDate('2026-11-27') } })).id;
  }

  const departments = {} as Record<DepartmentCode, string>;
  for (const d of departmentSeeds) departments[d.code] = (await tx.department.create({ data: { ...d, companyId } })).id;

  const employees = new Map<string, string>();
  for (const e of employeeSeeds) {
    const created = await tx.employee.create({
      data: {
        companyId, departmentId: departments[e.department], userId: e.userKey ? users[e.userKey] : null,
        employeeNumber: e.employeeNumber, firstName: e.firstName, lastName: e.lastName,
        preferredName: e.preferredName ?? null, email: employeeEmail(e), phone: e.phone, jobTitle: e.jobTitle,
        employmentType: e.employmentType, payType: e.payType, payRateCents: currentRate(e),
        hireDate: toDate(e.hireDate), status: e.status ?? 'ACTIVE',
        lastReviewOn: optionalDate(e.lastReviewOn), nextReviewOn: optionalDate(e.nextReviewOn),
        flsaStatus: e.flsaStatus, withholdingBps: Math.round(e.withholdingRate * 10_000),
        addressLine1: e.address.line1, city: 'Dallas', state: 'TX', postalCode: e.address.postalCode,
        emergencyContactName: e.emergency.name, emergencyContactRelation: e.emergency.relation, emergencyContactPhone: e.emergency.phone,
        handbookAcknowledgedOn: e.status === 'ONBOARDING' ? null : toDate(e.employeeNumber === 'EO-1001' ? '2026-01-05' : '2026-01-07'),
        onboardingCompletedOn: e.status === 'ONBOARDING' || e.payType === 'OWNER_DRAW' ? null : toDate(hr.onboardingDate(e.hireDate, 4)),
      },
    });
    employees.set(e.employeeNumber, created.id);
    if (e.manages) await tx.department.update({ where: { id: departments[e.manages] }, data: { managerId: created.id } });
  }

  for (const e of employeeSeeds) {
    if (e.manager) await tx.employee.update({ where: { id: employees.get(e.employeeNumber)! }, data: { managerId: employees.get(e.manager)! } });
  }

  const vendors = new Map<string, string>();
  for (const [i, { key, billPrefix: _prefix, contractStartDate, contractEndDate, ...v }] of vendorSeeds.entries()) {
    const created = await tx.vendor.create({
      data: {
        ...v, companyId, contractStartDate: optionalDate(contractStartDate), contractEndDate: optionalDate(contractEndDate),
        vendorNumber: `V-${1001 + i}`, taxIdRef: fictionalTaxRef(i), w9OnFile: !NO_W9.has(key),
        requiresPo: (PO_VENDORS as readonly string[]).includes(key),
      },
    });
    vendors.set(key, created.id);
  }

  const accounts = new Map<string, string>();
  for (const a of CHART_OF_ACCOUNTS) accounts.set(a.code, (await tx.ledgerAccount.create({ data: { ...a, companyId } })).id);

  const loans = new Map<string, string>();
  for (const loan of loanSeeds) {
    const { key, account: _account, fundedOn, firstPaymentOn, ...l } = loan;
    const created = await tx.loan.create({
      data: { ...l, companyId, fundedOn: toDate(fundedOn), firstPaymentOn: toDate(firstPaymentOn), paymentCents: monthlyPayment(loan) },
    });
    loans.set(key, created.id);
  }

  const assets = new Map<string, string>();
  for (const { account, vendor, financedBy, lot: _lot, warrantyMonths, purchaseDate, ...a } of assetSeeds) {
    const created = await tx.asset.create({
      data: {
        ...a, companyId, purchaseDate: toDate(purchaseDate), inServiceDate: toDate(IN_SERVICE_DATE),
        warrantyExpiresOn: warrantyMonths ? toDate(addMonths(IN_SERVICE_DATE, warrantyMonths)) : null,
        depreciationStart: toDate(IN_SERVICE_DATE), accountId: accounts.get(account)!,
        vendorId: vendor ? vendors.get(vendor)! : null,
        loanId: financedBy ? loans.get(financedBy)! : null,
      },
    });
    assets.set(a.assetTag, created.id);
  }

  return { users, departments, employees, vendors, accounts, loans, assets };
}

/** Returns journal line ids keyed by `${entryId}:${lineIndex}` for bank matching. */
async function insertLedger(tx: Tx, companyId: string, sim: ReturnType<typeof simulateBusiness>, ids: IdMaps) {
  // Historical entries are posted, numbered in date order (sim.entries is already sorted).
  await insertMany(sim.entries.map((e, i) => ({ e, n: i + 1 })), (chunk) =>
    tx.journalEntry.createMany({
      data: chunk.map(({ e, n }) => ({
        id: e.id, companyId, entryNumber: n, date: toDate(e.date), memo: e.memo, source: e.source,
        reference: e.reference ?? null, status: 'POSTED', postedAt: toDate(e.date),
      })),
    }),
  );

  const lineIds = new Map<string, string>();
  const lines = sim.entries.flatMap((e) =>
    e.lines.map((l, index) => ({
      id: (() => { const id = randomUUID(); lineIds.set(`${e.id}:${index}`, id); return id; })(),
      entryId: e.id, accountId: ids.accounts.get(l.account)!,
      debitCents: l.debit ?? 0, creditCents: l.credit ?? 0, memo: l.memo ?? null,
      vendorId: l.vendor ? ids.vendors.get(l.vendor)! : null,
      employeeId: l.employee ? ids.employees.get(l.employee)! : null,
    })),
  );
  await insertMany(lines, (chunk) => tx.journalLine.createMany({ data: chunk }));

  // Bills: approved on issue (owner sign-off), one line each, payments as separate records.
  const bills = sim.bills.map((b) => ({ ...b, id: randomUUID() }));
  await insertMany(bills, (chunk) =>
    tx.vendorBill.createMany({
      data: chunk.map((b) => ({
        id: b.id, companyId, vendorId: ids.vendors.get(b.vendorKey)!, billNumber: b.billNumber, description: b.description,
        issueDate: toDate(b.issueDate), dueDate: toDate(b.dueDate), amountCents: b.amountCents, paidCents: b.paidCents,
        paidOn: optionalDate(b.paidOn), status: b.status, expenseAccountId: ids.accounts.get(b.account)!,
        accrualEntryId: b.accrualEntryId, paymentEntryId: b.paymentEntryId,
        approvedAt: toDate(b.issueDate), approvedById: ids.users.owner,
      })),
    }),
  );
  // Itemized supplier bills get their lines (tied to PO lines) in insertProcurement.
  await insertMany(bills.filter((b) => !b.lines), (chunk) =>
    tx.vendorBillLine.createMany({
      data: chunk.map((b) => ({ billId: b.id, accountId: ids.accounts.get(b.account)!, description: b.description, amountCents: b.amountCents })),
    }),
  );
  const paidBills = bills.filter((b) => b.paidOn && b.paymentEntryId);
  await insertMany(paidBills, (chunk) =>
    tx.vendorPayment.createMany({
      data: chunk.map((b) => ({
        billId: b.id, date: toDate(b.paidOn!), amountCents: b.amountCents, method: paymentMethodFor(b.vendorKey),
        reference: b.billNumber, fromAccountId: ids.accounts.get('1000')!, entryId: b.paymentEntryId!,
      })),
    }),
  );

  await insertMany(sim.loanPayments, (chunk) =>
    tx.loanPayment.createMany({
      data: chunk.map((p) => ({
        loanId: ids.loans.get(p.loanKey)!, number: p.number, dueDate: toDate(p.dueDate), paymentCents: p.paymentCents,
        principalCents: p.principalCents, interestCents: p.interestCents, balanceAfterCents: p.balanceAfterCents,
        status: p.status, paidOn: optionalDate(p.paidOn), entryId: p.entryId,
      })),
    }),
  );

  const runs = sim.payrollRuns.map((r) => ({ ...r, id: randomUUID() }));
  await insertMany(runs, (chunk) =>
    tx.payrollRun.createMany({
      data: chunk.map(({ items: _items, ...r }) => ({
        ...r, companyId, periodStart: toDate(r.periodStart), periodEnd: toDate(r.periodEnd), payDate: toDate(r.payDate),
        approvedAt: toDate(r.periodEnd),
      })),
    }),
  );
  const items = runs.flatMap((r) =>
    r.items.map(({ employeeNumber, ...i }) => ({ ...i, runId: r.id, employeeId: ids.employees.get(employeeNumber)! })),
  );
  await insertMany(items, (chunk) => tx.payrollItem.createMany({ data: chunk }));

  await insertMany(sim.dailySales, (chunk) =>
    tx.dailySales.createMany({ data: chunk.map((d) => ({ ...d, companyId, date: toDate(d.date) })) }),
  );
  return { lineIds, runIdByPeriod: new Map(runs.map((r) => [r.periodStart, r.id])), bills };
}

async function insertTimeline(tx: Tx, companyId: string, ids: IdMaps) {
  const resolve = (entity?: { type: string; key: string }) => {
    if (!entity) return null;
    const map = { Vendor: ids.vendors, Employee: ids.employees, Asset: ids.assets, Loan: ids.loans }[entity.type];
    return map?.get(entity.key) ?? null;
  };

  await tx.companyEvent.createMany({
    data: eventSeeds.map((e) => ({
      companyId, date: toDate(e.date), type: e.type, title: e.title, description: e.description,
      amountCents: e.amountCents ?? null, entityType: e.entity?.type ?? null, entityId: resolve(e.entity),
    })),
  });

  await tx.document.createMany({
    data: documentSeeds.map((d) => ({
      companyId, title: d.title, category: d.category, description: d.description, fileName: d.fileName,
      documentType: d.category === 'HR' ? 'TRAINING' : d.title === 'Employee Handbook' ? 'HANDBOOK' : null,
      body: d.title === 'Employee Handbook' ? HANDBOOK_BODY : null,
      mimeType: 'application/pdf', sizeBytes: 120_000 + d.fileName.length * 3_100,
      storageKey: `documents/${d.fileName}`, issuedAt: toDate(d.issuedAt), expiresAt: optionalDate(d.expiresAt),
      vendorId: d.vendor ? ids.vendors.get(d.vendor)! : null,
      employeeId: d.employee ? ids.employees.get(d.employee)! : null,
      uploadedById: d.category === 'TAX' || d.category === 'FORMATION' ? ids.users.owner : ids.users.asstManager,
    })),
  });

  const resolveLink = (link?: string) => {
    if (!link) return null;
    const [kind, key] = link.split(':');
    if (kind === 'vendor' && key) return `/vendors/${ids.vendors.get(key)}`;
    if (kind === 'loan' && key) return `/finance/loans/${ids.loans.get(key)}`;
    return link;
  };
  await tx.notification.createMany({
    data: notificationSeeds.map((n) => ({
      companyId, userId: ids.users[n.user], type: n.type, title: n.title, message: n.message, link: resolveLink(n.link),
      createdAt: toDate(n.createdAt), readAt: n.read ? toDate(n.createdAt) : null,
    })),
  });

  await tx.auditLog.createMany({
    data: [
      { companyId, action: 'SYSTEM', entityType: 'Company', entityId: companyId, summary: 'Historical data imported (opening through Nov 27, 2026)' },
      { companyId, userId: ids.users.owner, action: 'CREATE', entityType: 'User', entityId: ids.users.asstManager, summary: 'Invited assistant manager', createdAt: toDate('2025-04-21') },
      { companyId, userId: ids.users.owner, action: 'CREATE', entityType: 'User', entityId: ids.users.bookkeeper, summary: 'Granted bookkeeper access to Okafor & Lane CPAs', createdAt: toDate('2025-04-22') },
      { companyId, userId: ids.users.owner, action: 'UPDATE', entityType: 'Vendor', entityId: ids.vendors.get('insurance')!, summary: 'Marked policy as pending renewal', createdAt: toDate('2026-11-12') },
      { companyId, userId: ids.users.owner, action: 'LOGIN', entityType: 'User', entityId: ids.users.owner, summary: 'Signed in', createdAt: toDate('2026-11-27') },
    ],
  });
}

async function insertOperations(tx: Tx, companyId: string, sim: ReturnType<typeof simulateBusiness>, ids: IdMaps) {
  const customers = new Map<string, string>();
  for (const { key, weeklyOrder: _w, paysAfter: _p, invoicePrefix: _i, ...c } of customerSeeds) {
    customers.set(key, (await tx.customer.create({ data: { ...c, companyId, city: 'Dallas', state: 'TX' } })).id);
  }
  const invoices = sim.invoices.map((i) => ({ ...i, id: randomUUID() }));
  await tx.customerInvoice.createMany({
    data: invoices.map(({ customerKey, issueDate, dueDate, paidOn, ...i }) => ({
      ...i, companyId, customerId: customers.get(customerKey)!,
      issueDate: toDate(issueDate), dueDate: toDate(dueDate), paidOn: optionalDate(paidOn), issuedAt: toDate(issueDate),
    })),
  });
  await tx.invoiceLine.createMany({
    data: invoices.map((i) => ({
      invoiceId: i.id, accountId: ids.accounts.get('4030')!, description: i.description,
      quantityMilli: 1000, unitPriceCents: i.subtotalCents, amountCents: i.subtotalCents, taxable: true,
    })),
  });
  await tx.customerPayment.createMany({
    data: invoices.filter((i) => i.paidOn && i.paymentEntryId).map((i) => ({
      invoiceId: i.id, date: toDate(i.paidOn!), amountCents: i.totalCents, method: 'ACH',
      reference: i.invoiceNumber, toAccountId: ids.accounts.get('1000')!, entryId: i.paymentEntryId!,
    })),
  });

  // Request numbers follow the order requests were reported.
  const byReported = [...maintenanceSeeds].sort((a, b) => (a.reportedOn ?? a.dueDate).localeCompare(b.reportedOn ?? b.dueDate) || a.title.localeCompare(b.title));
  const requestNumber = new Map(byReported.map((m, i) => [m, `MR-${1001 + i}`]));
  await tx.maintenanceTask.createMany({
    data: maintenanceSeeds.map((seed) => {
      const { asset, vendor, dueDate, completedOn, requestedBy, reportedOn, assignedTo, closedBy, ...m } = seed;
      const done = m.status === 'RESOLVED' || m.status === 'CLOSED';
      return {
        ...m, companyId, requestNumber: requestNumber.get(seed)!, assetId: asset ? ids.assets.get(asset)! : null, vendorId: vendor ? ids.vendors.get(vendor)! : null,
        assignedEmployeeId: assignedTo ? ids.employees.get(assignedTo)! : null,
        dueDate: toDate(dueDate), completedOn: optionalDate(completedOn), costCents: m.costCents ?? null,
        resolvedOn: done ? optionalDate(completedOn) : null, closedOn: m.status === 'CLOSED' ? optionalDate(completedOn) : null,
        closedById: closedBy ? ids.employees.get(closedBy)! : null,
        requestedById: requestedBy ? ids.employees.get(requestedBy)! : null, reportedOn: toDate(reportedOn ?? dueDate),
      };
    }),
  });

  const documents = new Map((await tx.document.findMany({ select: { id: true, title: true } })).map((d) => [d.title, d.id]));
  await tx.complianceItem.createMany({
    data: complianceSeeds.map(({ document, dueDate, completedOn, completedBy, ...c }) => ({
      ...c, companyId, dueDate: toDate(dueDate), completedOn: optionalDate(completedOn), completedById: completedBy ? ids.employees.get(completedBy)! : null,
      kind: ['PERMIT', 'INSURANCE', 'LICENSE'].includes(c.category) ? 'RENEWAL' : 'FILING',
      status: completedOn ? 'COMPLETED' : 'UPCOMING', documentId: document ? documents.get(document) ?? null : null,
    })),
  });

  await tx.accountingPeriod.createMany({
    data: periodSeeds().map((p) => ({
      ...p, companyId, closedOn: optionalDate(p.closedOn), reviewedOn: optionalDate(p.reviewedOn), notes: p.notes ?? null,
    })),
  });
}

async function insertFinance(
  tx: Tx, companyId: string, sim: ReturnType<typeof simulateBusiness>, ids: IdMaps, lineIds: Map<string, string>,
) {
  const budget = await tx.budget.create({ data: { ...BUDGET_2026, companyId, createdAt: toDate('2025-12-15') } });
  await tx.budgetLine.createMany({
    data: budgetLines().map((l) => ({ budgetId: budget.id, accountId: ids.accounts.get(l.account)!, month: l.month, amountCents: l.amountCents })),
  });

  const checking = ids.accounts.get('1000')!;
  const { transactions, reconciliations } = buildBankStatements(sim);
  await insertMany(transactions, (chunk) =>
    tx.bankTransaction.createMany({
      data: chunk.map((t) => {
        const lineId = t.match ? lineIds.get(`${t.match.entryId}:${t.match.lineIndex}`) : undefined;
        return {
          companyId, cashAccountId: checking, date: toDate(t.date), description: t.description, amountCents: t.amountCents,
          reference: t.reference, importBatch: t.importBatch, status: lineId ? 'MATCHED' : 'UNMATCHED', matchedLineId: lineId ?? null,
        };
      }),
    }),
  );
  await tx.bankReconciliation.createMany({
    data: reconciliations.map((r) => ({
      ...r, companyId, cashAccountId: checking, statementDate: toDate(r.statementDate), completedAt: optionalDate(r.completedAt),
    })),
  });
}

async function insertHr(tx: Tx, companyId: string, sim: ReturnType<typeof simulateBusiness>, ids: IdMaps, runIdByPeriod: Map<string, string>) {
  const emp = (n: string) => ids.employees.get(n)!;
  const seedOf = (n: string) => employeeSeeds.find((e) => e.employeeNumber === n)!;
  const fullName = (n: string) => `${seedOf(n).firstName} ${seedOf(n).lastName}`;

  await tx.employmentEvent.createMany({
    data: hr.buildEvents().map((e) => ({
      companyId, employeeId: emp(e.employee), type: e.type, effectiveDate: toDate(e.date), summary: e.summary,
      fromValue: e.from ? JSON.stringify(e.from) : null, toValue: e.to ? JSON.stringify(e.to) : null, reason: e.reason ?? null,
      createdById: ids.users.owner,
    })),
  });

  // Onboarding checklists: complete for everyone on staff; Kofi is partway through.
  const kofiDone = new Set(['w4', 'direct_deposit', 'food_handler']);
  await tx.checklistTask.createMany({
    data: employeeSeeds.filter((e) => e.payType !== 'OWNER_DRAW').flatMap((e) =>
      ONBOARDING_TEMPLATE.map((t, i) => {
        const done = e.status === 'ONBOARDING' ? kofiDone.has(t.key) : true;
        return {
          companyId, employeeId: emp(e.employeeNumber), kind: 'ONBOARDING', key: t.key, title: t.title, description: t.description,
          required: t.required, position: i,
          completedOn: done ? toDate(e.status === 'ONBOARDING' ? '2026-11-20' : hr.onboardingDate(e.hireDate, i)) : null,
          completedById: done ? ids.users.asstManager : null,
        };
      }),
    ),
  });

  const shifts = hr.buildShifts();
  const shiftIds = new Map<string, string>();
  for (const s of shifts) {
    const created = await tx.shift.create({
      data: { companyId, employeeId: emp(s.employee), date: toDate(s.date), startMinute: s.start, endMinute: s.end, breakMinutes: s.break, station: s.station },
    });
    shiftIds.set(s.key, created.id);
  }
  const paidRunId = runIdByPeriod.get(hr.PAID_PERIOD.start) ?? null;
  await tx.timeEntry.createMany({
    data: hr.buildTimeEntries(shifts, sim.payrollRuns, AS_OF).map((t) => ({
      companyId, employeeId: emp(t.employee), shiftId: t.shiftKey ? shiftIds.get(t.shiftKey) ?? null : null, date: toDate(t.date),
      clockIn: t.clockIn, clockOut: t.clockOut, breakMinutes: t.break, status: t.status,
      approvedById: t.approvedOn ? ids.users.asstManager : null, approvedAt: optionalDate(t.approvedOn),
      payrollRunId: t.inPaidRun ? paidRunId : null, notes: t.notes ?? null,
    })),
  });

  await tx.leaveRequest.createMany({
    data: hr.leaveSeeds.map((l) => ({
      companyId, employeeId: emp(l.employee), type: l.type, startDate: toDate(l.start), endDate: toDate(l.end), hours: l.hours,
      status: l.status, reason: l.reason, createdAt: toDate(l.created),
      decisionNote: 'note' in l ? l.note : null, decidedOn: 'decided' in l ? toDate(l.decided) : null,
      decidedById: 'decided' in l ? ids.users.asstManager : null,
    })),
  });

  // HR documents (fictional text).
  const company = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
  const departments = await tx.department.findMany({ where: { companyId } });
  const deptName = (code: string) => departments.find((d) => d.code === code)?.name ?? null;
  const docs: Prisma.DocumentCreateManyInput[] = [];
  const doc = (d: { title: string; type: string; employee?: string; issued: string; expires?: string | null; body: string; description?: string }) =>
    docs.push({
      companyId, title: d.title, category: 'HR', documentType: d.type, description: d.description ?? null,
      fileName: `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`, mimeType: 'application/pdf',
      sizeBytes: 40_000 + d.body.length * 2, storageKey: `hr/${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
      employeeId: d.employee ? emp(d.employee) : null, issuedAt: toDate(d.issued), expiresAt: optionalDate(d.expires ?? null),
      uploadedById: ids.users.asstManager, body: d.body,
    });

  for (const j of JOB_DESCRIPTIONS) doc({ title: `Job Description – ${j.title}`, type: 'JOB_DESCRIPTION', issued: '2025-04-15', body: jobDescriptionBody(j), description: j.summary });

  for (const e of employeeSeeds) {
    if (e.payType === 'OWNER_DRAW' || e.status === 'ONBOARDING') continue;
    const n = e.employeeNumber;
    const mgr = e.manager ? fullName(e.manager) : null;
    doc({
      title: `Employment Agreement – ${fullName(n)}`, type: 'EMPLOYMENT_AGREEMENT', employee: n, issued: e.hireDate,
      body: employmentAgreement({
        company, employee: { ...e, payRateCents: e.rates[0]!.cents }, department: deptName(e.department), manager: mgr,
        startDate: e.hireDate, signedBy: 'Tendai Moyo, Owner',
      }),
    });
    doc({ title: `New-Hire Paperwork – ${fullName(n)}`, type: 'ONBOARDING', employee: n, issued: e.hireDate, body: hr.onboardingRecordBody(fullName(n), n, e.hireDate) });
    if (n !== 'EO-1003' && n !== 'EO-1002') {
      const completed = hr.onboardingDate(e.hireDate, 4); // certificate earned in the first week
      doc({ title: `Food Handler Certificate – ${fullName(n)}`, type: 'TRAINING', employee: n, issued: completed, expires: addMonths(completed, 24),
        body: hr.trainingBody(fullName(n), 'Texas Food Handler (ANSI-accredited)', 'Lone Star Food Safety Online', completed, addMonths(completed, 24)) });
    }
    doc({ title: `Allergen Awareness Training – ${fullName(n)}`, type: 'TRAINING', employee: n, issued: '2026-01-12',
      body: hr.trainingBody(fullName(n), 'Allergen awareness and cross-contact', 'In-house (Wanjiru Kamau)', '2026-01-12', null) });
    if (e.department === 'BAR') {
      doc({ title: `Espresso Bar Certification – ${fullName(n)}`, type: 'TRAINING', employee: n, issued: addMonths(e.hireDate, 1),
        body: hr.trainingBody(fullName(n), 'Espresso bar fundamentals (dial-in, milk, workflow)', 'Trinity River Roasters training lab', addMonths(e.hireDate, 1), null) });
    }
    const review = hr.REVIEWS[n];
    if (review && e.lastReviewOn) {
      doc({ title: `Performance Review ${e.lastReviewOn.slice(0, 7)} – ${fullName(n)}`, type: 'PERFORMANCE_REVIEW', employee: n, issued: e.lastReviewOn,
        body: hr.reviewBody(fullName(n), e.jobTitle, e.lastReviewOn, mgr ?? 'Tendai Moyo', review) });
    }
  }
  doc({ title: hr.DISCIPLINARY.title + ' – Amara Okonkwo', type: 'DISCIPLINARY', employee: hr.DISCIPLINARY.employee, issued: hr.DISCIPLINARY.date, body: hr.DISCIPLINARY.body });
  await tx.document.createMany({ data: docs });
}

async function summarize(prisma: PrismaClient): Promise<SeedSummary> {
  const [companies, users, departments, employees, vendors, assets, ledgerAccounts, journalEntries, journalLines,
    vendorBills, loans, loanPayments, payrollRuns, payrollItems, dailySales, events, documents, notifications, auditLogs] =
    await Promise.all([
      prisma.company.count(), prisma.user.count(), prisma.department.count(), prisma.employee.count(),
      prisma.vendor.count(), prisma.asset.count(), prisma.ledgerAccount.count(), prisma.journalEntry.count(),
      prisma.journalLine.count(), prisma.vendorBill.count(), prisma.loan.count(), prisma.loanPayment.count(),
      prisma.payrollRun.count(), prisma.payrollItem.count(), prisma.dailySales.count(), prisma.companyEvent.count(),
      prisma.document.count(), prisma.notification.count(), prisma.auditLog.count(),
    ]);
  const [customers, customerInvoices, maintenanceTasks, complianceItems, accountingPeriods, vendorPayments, customerPayments, budgetLinesCount, bankTransactions, bankReconciliations] = await Promise.all([
    prisma.customer.count(), prisma.customerInvoice.count(), prisma.maintenanceTask.count(),
    prisma.complianceItem.count(), prisma.accountingPeriod.count(), prisma.vendorPayment.count(),
    prisma.customerPayment.count(), prisma.budgetLine.count(), prisma.bankTransaction.count(), prisma.bankReconciliation.count(),
  ]);
  const [employmentEvents, shifts, timeEntries, leaveRequests, checklistTasks] = await Promise.all([
    prisma.employmentEvent.count(), prisma.shift.count(), prisma.timeEntry.count(), prisma.leaveRequest.count(), prisma.checklistTask.count(),
  ]);
  const [sops, sopRevisions, checklistRuns, opsTasks, incidents, legalRecords, inspections, insurancePolicies] = await Promise.all([
    prisma.sop.count(), prisma.sopRevision.count(), prisma.checklistRun.count(), prisma.opsTask.count(), prisma.incident.count(),
    prisma.legalRecord.count(), prisma.regulatoryInspection.count(), prisma.insurancePolicy.count(),
  ]);
  return {
    sops, sopRevisions, checklistRuns, opsTasks, incidents, legalRecords, inspections, insurancePolicies,
    companies, users, departments, employees, vendors, assets, ledgerAccounts, journalEntries, journalLines,
    vendorBills, loans, loanPayments, payrollRuns, payrollItems, dailySales, events, documents, notifications, auditLogs,
    customers, customerInvoices, maintenanceTasks, complianceItems, accountingPeriods,
    vendorPayments, customerPayments, budgetLines: budgetLinesCount, bankTransactions, bankReconciliations,
    employmentEvents, shifts, timeEntries, leaveRequests, checklistTasks,
  };
}
