import { AS_OF, RANDOM_SEED, SALES_TAX_RATE } from '../constants';
import { addDays, type IsoDay } from '../dates';
import { Random } from '../random';
import type { LedgerBuilder } from './ledger';

export interface CustomerSeed {
  key: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  addressLine1: string;
  postalCode: string;
  notes: string;
  /** Typical weekly order subtotal in dollars. */
  weeklyOrder: number;
  /** Days after issue that this customer usually pays. */
  paysAfter: [number, number];
  invoicePrefix: string;
}

/** Fictional office customers from the Sept 2026 catering partnership. */
export const customerSeeds: CustomerSeed[] = [
  {
    key: 'dental', name: 'Bishop Arts Dental Group', contactName: 'Renee Whitfield',
    email: 'office@bishopartsdental.example', phone: '(214) 555-0196', addressLine1: '501 N Bishop Ave',
    postalCode: '75208', notes: 'Monday and Thursday staff breakfast: drip carafes and pastries.',
    weeklyOrder: 420, paysAfter: [24, 29], invoicePrefix: 'CAT-BAD',
  },
  {
    key: 'architects', name: 'Tenth Street Architects', contactName: 'Omar Haddad',
    email: 'ap@tenthstreetarch.example', phone: '(214) 555-0148', addressLine1: '330 W 10th St',
    postalCode: '75208', notes: 'Weekly client-meeting coffee service. Slow payer; AP runs monthly.',
    weeklyOrder: 560, paysAfter: [34, 44], invoicePrefix: 'CAT-TSA',
  },
];

export interface InvoiceRecord {
  customerKey: string;
  invoiceNumber: string;
  description: string;
  issueDate: IsoDay;
  dueDate: IsoDay;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  paidCents: number;
  paidOn: IsoDay | null;
  status: 'OPEN' | 'PAID';
  accrualEntryId: string;
  paymentEntryId: string | null;
}

const FIRST_INVOICE: IsoDay = '2026-09-14'; // Monday after the first catering week
/** Invoice left unpaid past due (customer AP lost it during a system change). */
const DISPUTED = { customer: 'architects', issueDate: '2026-10-12' };

/**
 * Weekly NET-30 catering invoices. Uses its own random stream so adding
 * receivables leaves every chunk-2 figure unchanged.
 */
export function simulateCatering(ledger: LedgerBuilder): InvoiceRecord[] {
  const rng = new Random(RANDOM_SEED + 1);
  const invoices: InvoiceRecord[] = [];

  for (const c of customerSeeds) {
    let seq = 100;
    for (let issue = FIRST_INVOICE; issue <= AS_OF; issue = addDays(issue, 7)) {
      seq += 1;
      const invoiceNumber = `${c.invoicePrefix}-${seq}`;
      const subtotal = Math.round(rng.jitter(c.weeklyOrder, 0.14) * 100);
      const tax = Math.round(subtotal * SALES_TAX_RATE);
      const total = subtotal + tax;
      const dueDate = addDays(issue, 30);
      const description = `Catering, week of ${addDays(issue, -7)}`;

      const accrualEntryId = ledger.post({
        date: issue, source: 'SALES', reference: invoiceNumber,
        memo: `Catering invoice ${invoiceNumber} – ${c.name}`,
        lines: [
          { account: '1100', debit: total },
          { account: '4030', credit: subtotal },
          { account: '2100', credit: tax },
        ],
      });

      const disputed = c.key === DISPUTED.customer && issue === DISPUTED.issueDate;
      const payOn = disputed ? null : addDays(issue, rng.int(c.paysAfter[0], c.paysAfter[1]));
      const paid = payOn !== null && payOn <= AS_OF;
      const paymentEntryId = paid
        ? ledger.post({
            date: payOn, source: 'SALES', reference: invoiceNumber,
            memo: `Customer payment – ${c.name} ${invoiceNumber}`,
            lines: [
              { account: '1000', debit: total },
              { account: '1100', credit: total },
            ],
          })
        : null;

      invoices.push({
        customerKey: c.key, invoiceNumber, description, issueDate: issue, dueDate,
        subtotalCents: subtotal, taxCents: tax, totalCents: total,
        paidCents: paid ? total : 0, paidOn: paid ? payOn : null,
        status: paid ? 'PAID' : 'OPEN',
        accrualEntryId, paymentEntryId,
      });
    }
  }
  return invoices;
}
