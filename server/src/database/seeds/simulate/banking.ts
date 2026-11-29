import { applyRateBps } from '@ember/shared';
import { AS_OF } from '../constants';
import { addDays, endOfMonth, monthKey, monthsBetween, type IsoDay } from '../dates';
import type { LedgerBuilder } from './ledger';

/** Reserve savings: owner sets aside cash once the business turns profitable. */
const SAVINGS_TRANSFERS: Array<{ date: IsoDay; cents: number; memo: string }> = [
  { date: '2026-05-20', cents: 6_000_00, memo: 'Open reserve savings account' },
  { date: '2026-09-28', cents: 4_000_00, memo: 'Top up reserve savings (strong September)' },
];
const SAVINGS_APY_BPS = 45; // 0.45% APY, credited monthly

/** Small monthly SaaS charges put on the business card, paid in full each month. */
const CARD_CHARGES: Array<{ day: number; cents: number; memo: string; account: '6710' | '6500' }> = [
  { day: 3, cents: 43_20, memo: 'Workspace email & documents (3 seats)', account: '6710' },
  { day: 9, cents: 14_99, memo: 'Social media design and scheduling tool', account: '6500' },
];
const CARD_START = '2025-06';
const CARD_PAYMENT_DAY = 25;

/**
 * Savings reserve and business credit card activity. Deterministic and
 * independent of the main PRNG stream, so chunk-2 figures elsewhere are unchanged.
 */
export function simulateBanking(ledger: LedgerBuilder) {
  for (const t of SAVINGS_TRANSFERS) {
    if (t.date > AS_OF) continue;
    ledger.post({
      date: t.date, source: 'ADJUSTMENT', reference: 'XFER-SAV',
      memo: `${t.memo} – transfer from checking`,
      lines: [
        { account: '1010', debit: t.cents },
        { account: '1000', credit: t.cents },
      ],
    });
  }

  // Interest credited on the last day of each month on the running savings balance.
  let savings = 0;
  for (const month of monthsBetween('2026-05', monthKey(AS_OF))) {
    const close = endOfMonth(month);
    for (const t of SAVINGS_TRANSFERS) if (monthKey(t.date) === month && t.date <= AS_OF) savings += t.cents;
    if (close > AS_OF || savings === 0) continue;
    const interest = Math.trunc(applyRateBps(savings, SAVINGS_APY_BPS) / 12);
    if (interest <= 0) continue;
    savings += interest;
    ledger.post({
      date: close, source: 'ADJUSTMENT', reference: `INT-${month}`,
      memo: `Savings interest – ${month}`,
      lines: [
        { account: '1010', debit: interest },
        { account: '4910', credit: interest },
      ],
    });
  }

  for (const month of monthsBetween(CARD_START, monthKey(AS_OF))) {
    let statement = 0;
    for (const c of CARD_CHARGES) {
      const date = `${month}-${String(c.day).padStart(2, '0')}`;
      if (date > AS_OF) continue;
      statement += c.cents;
      ledger.post({
        date, source: 'ADJUSTMENT', reference: `CARD-${month}`,
        memo: `Business card: ${c.memo}`,
        lines: [
          { account: c.account, debit: c.cents },
          { account: '2050', credit: c.cents },
        ],
      });
    }
    const payDate = addDays(`${month}-${CARD_PAYMENT_DAY}`, 0);
    if (statement > 0 && payDate <= AS_OF) {
      ledger.post({
        date: payDate, source: 'ADJUSTMENT', reference: `CARD-PMT-${month}`,
        memo: `Business card statement payment – ${month}`,
        lines: [
          { account: '2050', debit: statement },
          { account: '1000', credit: statement },
        ],
      });
    }
  }
}
