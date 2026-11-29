import { addDays, type IsoDay } from './dates';
import type { SimulationResult } from './simulate';
import { paymentMethodFor, vendorByKey } from './vendors';

export interface BankTxnSeed {
  date: IsoDay;
  description: string;
  amountCents: number;
  reference: string | null;
  /** Journal line this bank line clears; null for bank-only items. */
  match: { entryId: string; lineIndex: number } | null;
  importBatch: string;
}

export interface ReconciliationSeed {
  statementDate: IsoDay;
  statementBalanceCents: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  completedAt: IsoDay | null;
  notes: string;
}

/** The bank feed starts here; earlier activity is the reconciled opening balance. */
export const FEED_START: IsoDay = '2026-10-01';
const OCT_STATEMENT: IsoDay = '2026-10-31';
const NOV_STATEMENT: IsoDay = '2026-11-25';
const CHECK_CLEARING_DAYS = 5;

/** A card dispute the bookkeeper has not recorded yet: the reconciling item in November. */
const CHARGEBACK = { date: '2026-11-18', amountCents: -12_50, description: 'CHARGEBACK – CARD DISPUTE REF 88213', reference: 'CB-88213' };

function describe(source: string, memo: string, reference: string | undefined, method: 'ACH' | 'CHECK' | null, checkNo: number): string {
  if (method === 'CHECK') return `CHECK #${checkNo}`;
  const ref = reference ?? '';
  if (source === 'SALES' && ref.startsWith('Z-')) return 'BRIGHTPAY SETTLEMENT + CASH DEPOSIT';
  if (source === 'SALES') return `ACH CREDIT ${memo.replace(/^Customer payment – /, '').split(' CAT-')[0]!.toUpperCase()}`;
  if (source === 'MERCHANT_FEES') return 'BRIGHTPAY MERCHANT FEES';
  if (source === 'SALES_TAX') return 'TX COMPTROLLER SALES TAX';
  if (source === 'PAYROLL') return 'PAYROLL DIRECT DEPOSIT';
  if (source === 'PAYROLL_TAX') return ref.startsWith('UI-') ? 'TWC UNEMPLOYMENT TAX' : 'IRS EFTPS 941 DEPOSIT';
  if (source === 'LOAN') return `LOAN PAYMENT ${memo.split(' payment')[0]!.toUpperCase()}`;
  if (source === 'EQUITY') return memo.startsWith('Owner distribution') ? 'TRANSFER TO T MOYO' : 'DEPOSIT – OWNER';
  if (ref.startsWith('BANK-')) return 'MONTHLY SERVICE CHARGE';
  if (ref === 'XFER-SAV') return 'TRANSFER TO SAVINGS ••4471';
  if (ref.startsWith('CARD-PMT')) return 'FRONTIER BUSINESS VISA PAYMENT';
  return memo.toUpperCase().slice(0, 48);
}

/**
 * Builds an October statement (fully cleared, reconciled) and a Nov 1–25
 * statement (imported, mostly auto-matched, with one uncleared check and one
 * unrecorded chargeback) for the checking account.
 */
export function buildBankStatements(sim: SimulationResult): { transactions: BankTxnSeed[]; reconciliations: ReconciliationSeed[] } {
  const billByPaymentEntry = new Map(sim.bills.filter((b) => b.paymentEntryId).map((b) => [b.paymentEntryId!, b]));
  let checkNo = 1040;
  const transactions: BankTxnSeed[] = [];
  let openingBalance = 0;

  for (const e of sim.entries) {
    e.lines.forEach((l, lineIndex) => {
      if (l.account !== '1000') return;
      const amount = (l.debit ?? 0) - (l.credit ?? 0);
      if (e.date < FEED_START) {
        openingBalance += amount;
        return;
      }
      const bill = billByPaymentEntry.get(e.id);
      const method = bill ? paymentMethodFor(bill.vendorKey) : null;
      if (method === 'CHECK') checkNo += 1;
      const bankDate = method === 'CHECK' ? addDays(e.date, CHECK_CLEARING_DAYS) : e.date;
      if (bankDate > NOV_STATEMENT) return; // not on a statement yet
      transactions.push({
        date: bankDate,
        description: bill && method !== 'CHECK' ? `ACH DEBIT ${vendorByKey(bill.vendorKey).name.toUpperCase()}` : describe(e.source, e.memo, e.reference, method, checkNo),
        amountCents: amount,
        reference: method === 'CHECK' ? String(checkNo) : e.reference ?? null,
        match: { entryId: e.id, lineIndex },
        importBatch: bankDate <= OCT_STATEMENT ? 'statement-2026-10' : 'statement-2026-11',
      });
    });
  }

  transactions.push({ ...CHARGEBACK, match: null, importBatch: 'statement-2026-11' });
  transactions.sort((a, b) => a.date.localeCompare(b.date));

  const balanceThrough = (day: IsoDay) => openingBalance + transactions.filter((t) => t.date <= day).reduce((s, t) => s + t.amountCents, 0);

  return {
    transactions,
    reconciliations: [
      {
        statementDate: OCT_STATEMENT, statementBalanceCents: balanceThrough(OCT_STATEMENT), status: 'COMPLETED',
        completedAt: '2026-11-06', notes: 'Reconciled by Okafor & Lane CPAs.',
      },
      {
        statementDate: NOV_STATEMENT, statementBalanceCents: balanceThrough(NOV_STATEMENT), status: 'IN_PROGRESS',
        completedAt: null, notes: 'Mid-month statement imported Nov 26.',
      },
    ],
  };
}
