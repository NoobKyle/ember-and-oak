import type { LoanPaymentStatus, LoanType } from '@ember/shared';
import type { AccountCode } from '../chartOfAccounts';
import { AS_OF } from '../constants';
import { addMonths, type IsoDay } from '../dates';
import type { LedgerBuilder } from './ledger';

export interface LoanSeed {
  key: 'sba' | 'equipment';
  lender: string;
  type: LoanType;
  accountNumber: string;
  principalCents: number;
  rateBps: number;
  termMonths: number;
  fundedOn: IsoDay;
  firstPaymentOn: IsoDay;
  collateral: string;
  notes: string;
  account: AccountCode;
}

export const loanSeeds: LoanSeed[] = [
  {
    key: 'sba', lender: 'Frontier Community Bank', type: 'SBA_7A', accountNumber: 'FCB-SBA-77104',
    principalCents: 100_000_00, rateBps: 1025, termMonths: 120,
    fundedOn: '2025-03-10', firstPaymentOn: '2025-04-10',
    collateral: 'Blanket lien on business assets; personal guarantee by owner',
    notes: 'Funds buildout and working capital. Fixed rate.', account: '2500',
  },
  {
    key: 'equipment', lender: 'Summit Equipment Finance', type: 'EQUIPMENT_FINANCING', accountNumber: 'SEF-31876',
    principalCents: 22_000_00, rateBps: 890, termMonths: 48,
    fundedOn: '2025-05-02', firstPaymentOn: '2025-06-02',
    collateral: 'Espresso machine EQ-001 and grinders EQ-002/EQ-003',
    notes: 'Paid directly to the equipment dealer.', account: '2510',
  },
];

export interface ScheduledPayment {
  loanKey: LoanSeed['key'];
  number: number;
  dueDate: IsoDay;
  paymentCents: number;
  principalCents: number;
  interestCents: number;
  balanceAfterCents: number;
  status: LoanPaymentStatus;
  paidOn: IsoDay | null;
  entryId: string | null;
}

export function monthlyPayment(loan: LoanSeed): number {
  const r = loan.rateBps / 10_000 / 12;
  return Math.round((loan.principalCents * r) / (1 - (1 + r) ** -loan.termMonths));
}

/** Late payments: due date → actual paid date (cash crunch, Feb 2026). */
const LATE_PAYMENTS: Record<string, { paidOn: IsoDay; lateFeeCents: number }> = {
  'sba:2026-02-10': { paidOn: '2026-02-13', lateFeeCents: 80_00 },
};

/** Builds full amortization schedules and posts funding + payments through AS_OF. */
export function simulateLoans(ledger: LedgerBuilder): ScheduledPayment[] {
  const schedule: ScheduledPayment[] = [];

  for (const loan of loanSeeds) {
    if (loan.key === 'sba') {
      ledger.post({
        date: loan.fundedOn, source: 'LOAN', reference: loan.accountNumber,
        memo: `${loan.lender} SBA 7(a) loan funded`,
        lines: [
          { account: '1000', debit: loan.principalCents },
          { account: loan.account, credit: loan.principalCents },
        ],
      });
    } else {
      // Lender paid the dealer directly; the asset side is posted in startup.ts.
      ledger.post({
        date: loan.fundedOn, source: 'LOAN', reference: loan.accountNumber,
        memo: `${loan.lender} financing for espresso package`,
        lines: [
          { account: '1500', debit: loan.principalCents, memo: 'EQ-001, EQ-002, EQ-003' },
          { account: loan.account, credit: loan.principalCents },
        ],
      });
    }

    const payment = monthlyPayment(loan);
    const r = loan.rateBps / 10_000 / 12;
    let balance = loan.principalCents;

    for (let n = 1; n <= loan.termMonths; n++) {
      const dueDate = addMonths(loan.firstPaymentOn, n - 1);
      const interest = Math.round(balance * r);
      const isLast = n === loan.termMonths;
      const principal = isLast ? balance : payment - interest;
      balance -= principal;

      const late = LATE_PAYMENTS[`${loan.key}:${dueDate}`];
      const paidOn = late?.paidOn ?? dueDate;
      const isPaid = paidOn <= AS_OF;
      let entryId: string | null = null;

      if (isPaid) {
        entryId = ledger.post({
          date: paidOn, source: 'LOAN', reference: `${loan.accountNumber}#${n}`,
          memo: `${loan.lender} payment ${n} of ${loan.termMonths}`,
          lines: [
            { account: loan.account, debit: principal, memo: 'Principal' },
            { account: '7000', debit: interest, memo: 'Interest' },
            ...(late ? [{ account: '6720' as const, debit: late.lateFeeCents, memo: 'Late fee' }] : []),
            { account: '1000', credit: principal + interest + (late?.lateFeeCents ?? 0) },
          ],
        });
      }

      schedule.push({
        loanKey: loan.key, number: n, dueDate,
        paymentCents: principal + interest, principalCents: principal, interestCents: interest,
        balanceAfterCents: balance,
        status: isPaid ? (late ? 'LATE' : 'PAID') : 'SCHEDULED',
        paidOn: isPaid ? paidOn : null,
        entryId,
      });
    }
  }
  return schedule;
}
