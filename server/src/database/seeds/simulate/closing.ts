import { depreciationHistory, IN_SERVICE_DATE } from '../assets';
import { AS_OF, OWNER_DISTRIBUTIONS } from '../constants';
import { PO_START } from '../catalog';
import { endOfMonth, monthKey, monthsBetween } from '../dates';
import { COGS_ACCOUNTS, cogsRatio, type CogsCategory } from './expenses';
import type { LedgerBuilder } from './ledger';
import type { InvoiceRecord } from './catering';
import type { DailySalesRecord } from './sales';

/** Months whose books are closed (month-end on or before AS_OF). */
export const closedMonths = (): string[] =>
  monthsBetween('2025-01', monthKey(AS_OF)).filter((m) => endOfMonth(m) <= AS_OF);

/**
 * Month-end close: COGS relief from inventory, depreciation, prepaid
 * insurance amortization and bank fees. Also posts owner distributions.
 */
export function simulateClosing(ledger: LedgerBuilder, sales: DailySalesRecord[], invoices: InvoiceRecord[]) {
  // Per-asset straight-line amounts (same function the app uses); one entry per month.
  const history = [...depreciationHistory(monthKey(AS_OF)).values()];
  const depreciationFor = (month: string) => history.reduce((s, rows) => s + (rows.find((r) => r.month === month)?.amountCents ?? 0), 0);

  for (const month of closedMonths()) {
    const close = endOfMonth(month);

    // POS sales plus invoiced catering consume inventory at the same cost ratios.
    const monthSales = [
      ...sales.filter((s) => monthKey(s.date) === month).map((s) => ({ date: s.date, netCents: s.netCents })),
      ...invoices.filter((i) => monthKey(i.issueDate) === month).map((i) => ({ date: i.issueDate, netCents: i.subtotalCents })),
    ];
    // From the cutover, COGS comes from the perpetual inventory counts (simulate/inventory.ts).
    if (monthSales.length > 0 && month < monthKey(PO_START)) {
      const lines = (Object.keys(COGS_ACCOUNTS) as CogsCategory[]).map((cat) => ({
        account: COGS_ACCOUNTS[cat],
        debit: Math.round(monthSales.reduce((s, d) => s + d.netCents * cogsRatio(cat, d.date), 0)),
      }));
      const total = lines.reduce((s, l) => s + l.debit, 0);
      ledger.post({
        date: close, source: 'INVENTORY', reference: `COGS-${month}`,
        memo: `Cost of goods sold – ${month} (inventory count)`,
        lines: [...lines, { account: '1200', credit: total }],
      });
    }

    const depreciation = depreciationFor(month);
    if (close >= endOfMonth(monthKey(IN_SERVICE_DATE)) && depreciation > 0) {
      ledger.post({
        date: close, source: 'DEPRECIATION', reference: `DEP-${month}`,
        memo: `Depreciation & amortization – ${month}`,
        lines: [
          { account: '6900', debit: depreciation },
          { account: '1590', credit: depreciation },
        ],
      });
    }

    if (month >= '2025-05' && month <= '2025-12') {
      ledger.post({
        date: close, source: 'ADJUSTMENT', reference: `PPD-INS-${month}`,
        memo: `Amortize prepaid insurance – ${month}`,
        lines: [
          { account: '6300', debit: 380_00, vendor: 'insurance' },
          { account: '1300', credit: 380_00 },
        ],
      });
    }

    ledger.post({
      date: close, source: 'ADJUSTMENT', reference: `BANK-${month}`,
      memo: `Monthly account service fee – ${month}`,
      lines: [
        { account: '6720', debit: 18_00 },
        { account: '1000', credit: 18_00 },
      ],
    });
  }

  for (const d of OWNER_DISTRIBUTIONS) {
    for (const month of monthsBetween(d.from, d.to)) {
      const date = `${month}-05`;
      if (date > AS_OF) continue;
      ledger.post({
        date, source: 'EQUITY', reference: `DRAW-${month}`,
        memo: `Owner distribution – ${month}`,
        lines: [
          { account: '3100', debit: d.cents },
          { account: '1000', credit: d.cents },
        ],
      });
    }
  }
}
