import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { assetSeeds, IN_SERVICE_DATE } from './assets';
import { buildBankStatements } from './bankStatements';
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
import { paymentMethodFor, vendorSeeds } from './vendors';

type Tx = Prisma.TransactionClient;

const CHUNK = 500;
async function insertMany<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await insert(rows.slice(i, i + CHUNK));
}

const optionalDate = (day?: string | null) => (day ? toDate(day) : null);

/** Deletes every row in dependency order (children before parents). */
async function clearDatabase(tx: Tx) {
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
      const lineIds = await insertLedger(tx, companyId, sim, ids);
      await insertTimeline(tx, companyId, ids);
      await insertOperations(tx, companyId, sim, ids);
      await insertFinance(tx, companyId, sim, ids, lineIds);
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  return summarize(prisma);
}

interface IdMaps {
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
        hireDate: toDate(e.hireDate), status: 'ACTIVE',
        lastReviewOn: optionalDate(e.lastReviewOn), nextReviewOn: optionalDate(e.nextReviewOn),
      },
    });
    employees.set(e.employeeNumber, created.id);
    if (e.manages) await tx.department.update({ where: { id: departments[e.manages] }, data: { managerId: created.id } });
  }

  const vendors = new Map<string, string>();
  for (const { key, billPrefix: _prefix, contractStartDate, contractEndDate, ...v } of vendorSeeds) {
    const created = await tx.vendor.create({
      data: { ...v, companyId, contractStartDate: optionalDate(contractStartDate), contractEndDate: optionalDate(contractEndDate) },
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
  for (const { account: _a, vendor, financedBy, lot: _lot, warrantyMonths, purchaseDate, ...a } of assetSeeds) {
    const created = await tx.asset.create({
      data: {
        ...a, companyId, purchaseDate: toDate(purchaseDate), inServiceDate: toDate(IN_SERVICE_DATE),
        warrantyExpiresOn: warrantyMonths ? toDate(addMonths(IN_SERVICE_DATE, warrantyMonths)) : null,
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
  await insertMany(bills, (chunk) =>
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
  return lineIds;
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

  await tx.maintenanceTask.createMany({
    data: maintenanceSeeds.map(({ asset, vendor, dueDate, completedOn, ...m }) => ({
      ...m, companyId, assetId: asset ? ids.assets.get(asset)! : null, vendorId: vendor ? ids.vendors.get(vendor)! : null,
      dueDate: toDate(dueDate), completedOn: optionalDate(completedOn), costCents: m.costCents ?? null,
    })),
  });

  const documents = new Map((await tx.document.findMany({ select: { id: true, title: true } })).map((d) => [d.title, d.id]));
  await tx.complianceItem.createMany({
    data: complianceSeeds.map(({ document, dueDate, completedOn, ...c }) => ({
      ...c, companyId, dueDate: toDate(dueDate), completedOn: optionalDate(completedOn),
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
  return {
    companies, users, departments, employees, vendors, assets, ledgerAccounts, journalEntries, journalLines,
    vendorBills, loans, loanPayments, payrollRuns, payrollItems, dailySales, events, documents, notifications, auditLogs,
    customers, customerInvoices, maintenanceTasks, complianceItems, accountingPeriods,
    vendorPayments, customerPayments, budgetLines: budgetLinesCount, bankTransactions, bankReconciliations,
  };
}
