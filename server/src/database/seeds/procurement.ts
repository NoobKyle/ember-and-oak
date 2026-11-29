import type { Prisma } from '@prisma/client';
import { contractTypeFor, formatPoNumber, formatReceiptNumber, formatRequestNumber } from '../../services/procurement/defaults';
import { rematchBill } from '../../services/procurement/matching';
import { ACCEPTED_DISCREPANCIES, buildOrderLines, CATALOG, LATE_DELIVERIES, LEAD_DAYS, type OrderLineSpec } from './catalog';
import { AS_OF } from './constants';
import { addDays, toDate, type IsoDay } from './dates';
import type { IdMaps } from './index';
import type { BillRecord } from './simulate/bills';
import { TERMS_DAYS, vendorByKey, vendorSeeds } from './vendors';

type Tx = Prisma.TransactionClient;
type SeededBill = BillRecord & { id: string };

// ── Fictional procurement story ────────────────────────────────────────────

const CONTRACT_TITLES: Record<string, { title: string; terms: string; autoRenew?: boolean }> = {
  roaster: { title: 'Wholesale coffee supply agreement', terms: 'Weekly Tuesday delivery; prices fixed through April 2027 except green-coffee pass-through above 10%. Net 15.' },
  dairy: { title: 'Dairy co-op standing order', terms: 'Mon/Wed/Fri delivery; price list may change with 30 days’ notice. Net 15.', autoRenew: true },
  bakery: { title: 'Daily pastry supply agreement', terms: 'Delivery by 6:15 a.m. daily; order changes by 2 p.m. the prior day. Net 15.' },
  cleaning: { title: 'Janitorial supply account', terms: 'Month-to-month; free delivery over $150.', autoRenew: true },
  espressoService: { title: 'Preventive maintenance agreement', terms: 'Quarterly PM visits; 4-hour emergency response; parts at list less 10%.' },
  electric: { title: 'Fixed-rate commercial electric', terms: '24-month fixed energy rate; autopay on the 18th.' },
  internet: { title: 'Business fiber service', terms: '500 Mbps, static IP, 24-month term.' },
  insurance: { title: 'Business owner’s policy + workers’ comp', terms: 'General liability, property and workers’ comp. Renewal quote received at +12%.' },
  accountant: { title: 'Bookkeeping & tax engagement letter', terms: 'Monthly bookkeeping and payroll filings; annual return billed separately.', autoRenew: true },
  landlord: { title: 'Retail lease – 1,500 sq ft', terms: '10-year NNN lease; 3% annual escalation; two 5-year renewal options.' },
  pos: { title: 'POS software & processing agreement', terms: 'Subscription plus 2.65% + $0.10 per card transaction.' },
  marketing: { title: 'Social media & local ads retainer', terms: 'Month-to-month retainer; 30 days’ notice to cancel.', autoRenew: true },
  contractor: { title: 'Buildout construction contract', terms: 'Fixed-price buildout; job complete and closed out June 2025.' },
};

const NOTES: Record<string, Array<{ date: IsoDay; author: string; body: string }>> = {
  roaster: [
    { date: '2026-08-20', author: 'Tendai Moyo', body: 'Starting September every order goes on a PO. Elena is fine with emailed POs by Friday for Tuesday delivery.' },
    { date: '2026-09-22', author: 'Tendai Moyo', body: 'Brazil lot delayed. Approved the Ethiopia substitute for two weeks at $58.50/bag.' },
    { date: '2026-11-18', author: 'Wanjiru Kamau', body: 'Asked about a holiday blend for retail. Sample bags arriving next week.' },
  ],
  dairy: [
    { date: '2026-02-12', author: 'Tendai Moyo', body: '8% price increase effective March 1 (feed and fuel). Compared with two other distributors; still the best for oat milk.' },
    { date: '2026-10-13', author: 'Tendai Moyo', body: 'One-time $18 fuel surcharge on the Oct 12 delivery. Accepted after a call with Walt.' },
  ],
  bakery: [{ date: '2026-11-25', author: 'Wanjiru Kamau', body: 'Rosa’s office re-sent the Nov 16 statement by mistake. Holding it as a duplicate.' }],
  packaging: [
    { date: '2026-09-30', author: 'Kwame Mensah', body: 'Delivery came 3 days late; we borrowed sleeves from the bakery. Tyler says their carrier changed routes.' },
    { date: '2026-11-24', author: 'Kwame Mensah', body: 'Holiday cup order short 5 cases of 16 oz cups. Back-ordered, ETA Dec 2.' },
  ],
  syrups: [{ date: '2026-11-20', author: 'Kwame Mensah', body: 'Ran low on chai during the cold snap. Called in a restock by phone, so no PO.' }],
  insurance: [{ date: '2026-11-12', author: 'Tendai Moyo', body: 'Renewal quote +12%. Requested a competing quote from another carrier before Dec 15.' }],
};

/** Who signed for deliveries: openers take dairy and pastry, the assistant manager takes the rest. */
const RECEIVER: Record<string, string> = { dairy: 'EO-1003', bakery: 'EO-1003', roaster: 'EO-1002', packaging: 'EO-1002', syrups: 'EO-1002' };

interface PoSpec {
  vendor: string;
  orderDate: IsoDay;
  expectedDate: IsoDay;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED';
  notes?: string;
  lines: Array<{ sku: string | null; description: string; unit: string; quantity: number; unitPriceCents: number; accountCode?: string }>;
  receipts: Array<{ date: IsoDay; quantities: number[]; notes?: string }>;
  /** Historical bill this PO belongs to. */
  bill?: SeededBill;
  key?: string;
}

const poLinesFrom = (lines: OrderLineSpec[]) =>
  lines.filter((l) => !l.invoiceOnly).map((l) => ({ sku: l.sku, description: l.description.replace(/ \(substituted.*\)$/, ''), unit: l.unit, quantity: l.quantity, unitPriceCents: l.poUnitCents }));

const item = (vendor: string, sku: string) => CATALOG[vendor]!.find((i) => i.sku === sku)!;
const catalogLine = (vendor: string, sku: string, quantity: number) => {
  const i = item(vendor, sku);
  return { sku, description: i.name, unit: i.unit, quantity, unitPriceCents: i.unitPriceCents };
};

export async function insertProcurement(tx: Tx, companyId: string, ids: IdMaps, bills: SeededBill[]) {
  const vendorId = (key: string) => ids.vendors.get(key)!;
  const account = (code: string) => ids.accounts.get(code)!;
  const emp = (n: string) => ids.employees.get(n)!;

  // Catalog
  const items = new Map<string, string>();
  for (const [vendor, list] of Object.entries(CATALOG)) {
    for (const i of list) {
      const created = await tx.purchaseItem.create({
        data: { companyId, vendorId: vendorId(vendor), sku: i.sku, name: i.name, unit: i.unit, unitPriceCents: i.unitPriceCents, accountId: account('1200') },
      });
      items.set(`${vendor}:${i.sku}`, created.id);
    }
  }

  // Contracts and notes
  const yearAgo = addDays(AS_OF, -365);
  for (const v of vendorSeeds) {
    if (!v.contractStartDate) continue;
    const meta = CONTRACT_TITLES[v.key] ?? { title: `${v.name} agreement`, terms: '' };
    const annual = bills.filter((b) => b.vendorKey === v.key && b.issueDate > yearAgo).reduce((s, b) => s + b.amountCents, 0);
    await tx.vendorContract.create({
      data: {
        companyId, vendorId: vendorId(v.key), title: meta.title, type: contractTypeFor(v.category), startDate: toDate(v.contractStartDate),
        endDate: v.contractEndDate ? toDate(v.contractEndDate) : null, autoRenew: meta.autoRenew ?? v.contractStatus === 'MONTH_TO_MONTH',
        annualValueCents: annual || null, terms: meta.terms || null, status: v.contractStatus,
      },
    });
  }
  await tx.vendorNote.createMany({
    data: Object.entries(NOTES).flatMap(([vendor, notes]) => notes.map((n) => ({ companyId, vendorId: vendorId(vendor), date: toDate(n.date), authorName: n.author, body: n.body }))),
  });

  // Historical POs, one per itemized supplier bill
  const specs: PoSpec[] = bills
    .filter((b) => b.lines)
    .map((b) => {
      const late = LATE_DELIVERIES[`${b.vendorKey}:${b.issueDate}`] ?? 0;
      const expectedDate = addDays(b.issueDate, -late);
      const lines = poLinesFrom(b.lines!);
      return {
        vendor: b.vendorKey, orderDate: addDays(expectedDate, -LEAD_DAYS[b.vendorKey]!), expectedDate, status: 'RECEIVED' as const, bill: b,
        lines, receipts: [{ date: b.issueDate, quantities: lines.map((l) => l.quantity), notes: late ? `Arrived ${late} day${late === 1 ? '' : 's'} late.` : undefined }],
      };
    });

  // Open procurement work as of the business date
  const lastRoaster = bills.filter((b) => b.vendorKey === 'roaster' && b.lines).at(-1)!;
  specs.push(
    {
      key: 'dairyTopUp', vendor: 'dairy', orderDate: '2026-11-23', expectedDate: '2026-11-25', status: 'RECEIVED',
      notes: 'Extra Wednesday delivery for the Thanksgiving-week rush.',
      lines: [catalogLine('dairy', 'WHL-GAL', 24), catalogLine('dairy', 'OAT-HG', 18), catalogLine('dairy', 'HH-QT', 12)],
      receipts: [{ date: '2026-11-25', quantities: [24, 18, 12] }],
    },
    {
      key: 'holidayCups', vendor: 'packaging', orderDate: '2026-11-13', expectedDate: '2026-11-20', status: 'PARTIALLY_RECEIVED',
      notes: 'Holiday-season cup stock.',
      lines: [catalogLine('packaging', 'CUP16-CS', 20), catalogLine('packaging', 'LID-CS', 10)],
      receipts: [{ date: '2026-11-24', quantities: [15, 10], notes: '5 cases of 16 oz cups back-ordered.' }],
    },
    {
      key: 'roasterNext', vendor: 'roaster', orderDate: '2026-11-27', expectedDate: '2026-12-01', status: 'ORDERED',
      lines: poLinesFrom(buildOrderLines('roaster', lastRoaster.amountCents, '2026-12-01')), receipts: [],
    },
    {
      key: 'holidaySyrups', vendor: 'syrups', orderDate: '2026-11-26', expectedDate: '2026-12-03', status: 'SUBMITTED',
      notes: 'Holiday drink menu launches Dec 5.',
      lines: [
        { sku: null, description: 'Peppermint syrup, 750 ml (seasonal)', unit: 'bottle', quantity: 12, unitPriceCents: 9_25 },
        { sku: null, description: 'Gingerbread syrup, 750 ml (seasonal)', unit: 'bottle', quantity: 12, unitPriceCents: 9_25 },
        catalogLine('syrups', 'VAN-750', 12),
      ],
      receipts: [],
    },
    {
      key: 'holidaySleeves', vendor: 'packaging', orderDate: '2026-11-27', expectedDate: '2026-12-08', status: 'DRAFT',
      notes: 'Printed holiday sleeves; confirm artwork before submitting.',
      lines: [catalogLine('packaging', 'SLV-CS', 6), catalogLine('packaging', 'LID-CS', 4)],
      receipts: [],
    },
  );

  specs.sort((a, b) => a.orderDate.localeCompare(b.orderDate) || a.vendor.localeCompare(b.vendor));
  const poIds = new Map<string, { id: string; lineIds: string[] }>();
  let receiptNo = 1001;
  for (const [n, s] of specs.entries()) {
    const total = s.lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
    const placed = ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(s.status);
    const lastReceipt = s.receipts.at(-1)?.date;
    const po = await tx.purchaseOrder.create({
      data: {
        companyId, poNumber: formatPoNumber(1001 + n), vendorId: vendorId(s.vendor), orderDate: toDate(s.orderDate), expectedDate: toDate(s.expectedDate),
        status: s.status, totalCents: total, notes: s.notes ?? null,
        submittedAt: s.status === 'DRAFT' ? null : toDate(s.orderDate),
        approvedAt: placed ? toDate(s.orderDate) : null, approvedById: placed ? ids.users.owner : null,
        orderedAt: placed ? toDate(s.orderDate) : null,
        receivedAt: s.status === 'RECEIVED' && lastReceipt ? toDate(lastReceipt) : null,
        lines: {
          create: s.lines.map((l, i) => ({
            itemId: l.sku ? items.get(`${s.vendor}:${l.sku}`) ?? null : null, description: l.description, unit: l.unit,
            accountId: account(l.accountCode ?? '1200'), quantity: l.quantity, unitPriceCents: l.unitPriceCents,
            amountCents: l.quantity * l.unitPriceCents, position: i,
            receivedQty: s.receipts.reduce((sum, r) => sum + (r.quantities[i] ?? 0), 0),
          })),
        },
      },
      include: { lines: { orderBy: { position: 'asc' } } },
    });
    const lineIds = po.lines.map((l) => l.id);
    poIds.set(s.key ?? `bill:${s.bill!.id}`, { id: po.id, lineIds });

    for (const r of s.receipts) {
      await tx.goodsReceipt.create({
        data: {
          companyId, receiptNumber: formatReceiptNumber(receiptNo++), poId: po.id, receivedOn: toDate(r.date), receivedById: emp(RECEIVER[s.vendor] ?? 'EO-1002'),
          notes: r.notes ?? null,
          lines: { create: r.quantities.map((q, i) => ({ poLineId: lineIds[i]!, quantityReceived: q })).filter((l) => l.quantityReceived > 0) },
        },
      });
    }

    // Attach the historical bill: itemized lines tied to PO lines, then match it as it was at the time.
    if (s.bill) {
      const b = s.bill;
      let poIndex = 0;
      await tx.vendorBillLine.createMany({
        data: b.lines!.map((l, i) => ({
          billId: b.id, accountId: account('1200'), description: l.description, amountCents: l.quantity * l.billedUnitCents, position: i,
          quantity: l.quantity, unitPriceCents: l.billedUnitCents, poLineId: l.invoiceOnly ? null : lineIds[poIndex++]!,
        })),
      });
      await tx.vendorBill.update({ where: { id: b.id }, data: { purchaseOrderId: po.id } });
      const status = await rematchBill(tx, b.id, { today: b.issueDate, force: true });
      if (status === 'EXCEPTION') {
        const accepted = ACCEPTED_DISCREPANCIES[`${b.vendorKey}:${b.issueDate}`];
        if (!accepted) throw new Error(`Unexpected match exception on seeded bill ${b.billNumber}`);
        await tx.invoiceMatchIssue.updateMany({ where: { billId: b.id, resolution: 'OPEN' }, data: { resolution: 'ACCEPTED', note: accepted.note, resolvedOn: toDate(addDays(b.issueDate, 1)) } });
        await tx.vendorBill.update({ where: { id: b.id }, data: { matchStatus: 'OVERRIDDEN', overrideReason: accepted.note, matchedAt: toDate(addDays(b.issueDate, 1)) } });
      }
    }
  }

  // Invoices waiting in the review queue (drafts, so nothing is posted yet)
  const draftBill = async (vendor: string, input: {
    billNumber: string; issueDate: IsoDay; description: string; poKey?: string;
    lines: Array<{ poIndex?: number; description: string; quantity: number; unitPriceCents: number }>;
  }) => {
    const v = vendorByKey(vendor);
    const po = input.poKey ? poIds.get(input.poKey)! : null;
    const amount = input.lines.reduce((s, l) => s + l.quantity * l.unitPriceCents, 0);
    const bill = await tx.vendorBill.create({
      data: {
        companyId, vendorId: vendorId(vendor), billNumber: input.billNumber, description: input.description,
        issueDate: toDate(input.issueDate), dueDate: toDate(addDays(input.issueDate, TERMS_DAYS[v.paymentTerms])), amountCents: amount,
        status: 'DRAFT', expenseAccountId: account('1200'), purchaseOrderId: po?.id ?? null,
        lines: {
          create: input.lines.map((l, i) => ({
            accountId: account('1200'), description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents,
            amountCents: l.quantity * l.unitPriceCents, position: i, poLineId: po && l.poIndex !== undefined ? po.lineIds[l.poIndex]! : null,
          })),
        },
      },
    });
    await rematchBill(tx, bill.id, { today: AS_OF });
    return bill;
  };

  // 1. Price: oat milk billed above the PO price.
  await draftBill('dairy', {
    billNumber: 'LSD-2611-W25', issueDate: '2026-11-25', description: 'Extra Wednesday delivery', poKey: 'dairyTopUp',
    lines: [
      { poIndex: 0, description: 'Whole milk, gallon', quantity: 24, unitPriceCents: 4_85 },
      { poIndex: 1, description: 'Oat milk barista, ½ gallon', quantity: 18, unitPriceCents: 4_10 },
      { poIndex: 2, description: 'Half & half, quart', quantity: 12, unitPriceCents: 3_20 },
    ],
  });
  // 2. Quantity: billed for cups that are still back-ordered.
  await draftBill('packaging', {
    billNumber: 'GCP-2611-H20', issueDate: '2026-11-24', description: 'Holiday cup stock', poKey: 'holidayCups',
    lines: [
      { poIndex: 0, description: '16 oz compostable hot cups (1,000)', quantity: 20, unitPriceCents: 92_00 },
      { poIndex: 1, description: 'Sip lids (1,000)', quantity: 10, unitPriceCents: 41_00 },
    ],
  });
  // 3. Duplicate: the bakery re-sent the Nov 16 statement.
  const original = bills.find((b) => b.vendorKey === 'bakery' && b.issueDate === '2026-11-16')!;
  await draftBill('bakery', {
    billNumber: original.billNumber, issueDate: original.issueDate, description: `${original.description} (received again Nov 25)`, poKey: `bill:${original.id}`,
    lines: original.lines!.map((l, i) => ({ poIndex: i, description: l.description, quantity: l.quantity, unitPriceCents: l.billedUnitCents })),
  });
  // 4. Missing PO: chai restock ordered by phone.
  await draftBill('syrups', {
    billNumber: 'BBS-2611-P07', issueDate: '2026-11-20', description: 'Chai restock (phone order)',
    lines: [{ description: 'Chai concentrate, 32 oz', quantity: 24, unitPriceCents: 6_40 }],
  });

  // Purchase requests
  const requests: Array<{
    by: string; vendor: string | null; on: IsoDay; neededBy: IsoDay | null; justification: string; status: string;
    note?: string; reviewedOn?: IsoDay; poKey?: string; lines: Array<{ sku?: string; vendorForSku?: string; description: string; quantity: number; estUnitCents: number }>;
  }> = [
    {
      by: 'EO-1002', vendor: 'syrups', on: '2026-11-24', neededBy: '2026-12-04', status: 'CONVERTED', reviewedOn: '2026-11-25', poKey: 'holidaySyrups',
      justification: 'Holiday drink menu (peppermint mocha, gingerbread latte) launches Dec 5.', note: 'Approved. Keep it to one case of each.',
      lines: [
        { description: 'Peppermint syrup, 750 ml', quantity: 12, estUnitCents: 9_25 },
        { description: 'Gingerbread syrup, 750 ml', quantity: 12, estUnitCents: 9_25 },
        { sku: 'VAN-750', description: 'Vanilla syrup, 750 ml', quantity: 12, estUnitCents: 8_90 },
      ],
    },
    {
      by: 'EO-1003', vendor: 'espressoService', on: '2026-11-26', neededBy: '2026-12-04', status: 'SUBMITTED',
      justification: 'Espresso grinder #1 burrs are past 1,000 lb. Shots are running fast and grind is inconsistent.',
      lines: [{ description: 'Replacement burr set, 83 mm (installed)', quantity: 1, estUnitCents: 145_00 }],
    },
    {
      by: 'EO-1002', vendor: 'roaster', on: '2026-11-23', neededBy: '2026-12-05', status: 'APPROVED', reviewedOn: '2026-11-25',
      justification: 'Retail shelf for holiday gifting: last year we sold out of bags the second week of December.',
      note: 'Approved. Add to the Dec 8 roaster order.',
      lines: [{ sku: 'RTL-12OZ', description: 'Retail whole bean, 12 oz', quantity: 48, estUnitCents: 9_75 }],
    },
    {
      by: 'EO-1005', vendor: 'restaurantSupply', on: '2026-11-17', neededBy: null, status: 'REJECTED', reviewedOn: '2026-11-20',
      justification: 'A second milk frother would speed up the morning rush when both steam wands are busy.',
      note: 'Not this quarter. Revisit after the holiday rush once January cash is clearer.',
      lines: [{ description: 'Automatic milk frother, commercial', quantity: 1, estUnitCents: 389_00 }],
    },
  ];
  for (const [n, r] of requests.sort((a, b) => a.on.localeCompare(b.on)).entries()) {
    await tx.purchaseRequest.create({
      data: {
        companyId, requestNumber: formatRequestNumber(1001 + n), requestedById: emp(r.by), vendorId: r.vendor ? vendorId(r.vendor) : null,
        requestedOn: toDate(r.on), neededBy: r.neededBy ? toDate(r.neededBy) : null, justification: r.justification, status: r.status,
        reviewNote: r.note ?? null, reviewedOn: r.reviewedOn ? toDate(r.reviewedOn) : null,
        purchaseOrderId: r.poKey ? poIds.get(r.poKey)!.id : null,
        lines: {
          create: r.lines.map((l, i) => ({
            itemId: l.sku && r.vendor ? items.get(`${r.vendor}:${l.sku}`) ?? null : null, description: l.description, quantity: l.quantity, estUnitCents: l.estUnitCents, position: i,
          })),
        },
      },
    });
  }
}
