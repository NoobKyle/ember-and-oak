import {
  AS_OF,
  AVG_TICKET_CENTS,
  CARD_FEE_PER_TX_CENTS,
  CARD_FEE_RATE,
  CARD_SHARE,
  DECEMBER_RETAIL_SHARE,
  DISCOUNT_RATE,
  MENU_PRICE_INCREASE_DATE,
  MENU_PRICE_INDEX_AFTER,
  MONTHLY_NET_SALES_TARGET,
  SALES_MIX,
  SALES_TAX_RATE,
  SOFT_OPEN,
  SPECIAL_DAYS,
  WEEKDAY_FACTORS,
} from '../constants';
import { daysBetween, endOfMonth, monthKey, startOfMonth, weekday, type IsoDay } from '../dates';
import type { Random } from '../random';
import type { LedgerBuilder } from './ledger';

export interface DailySalesRecord {
  date: IsoDay;
  transactions: number;
  grossCents: number;
  discountCents: number;
  beverageCents: number;
  foodCents: number;
  retailCents: number;
  netCents: number;
  salesTaxCents: number;
  cardCents: number;
  cashCents: number;
  cardFeeCents: number;
  entryId: string;
}

const dayFactor = (day: IsoDay): number => (WEEKDAY_FACTORS[weekday(day)] ?? 1) * (SPECIAL_DAYS[day] ?? 1);

export const priceIndex = (day: IsoDay): number => (day >= MENU_PRICE_INCREASE_DATE ? MENU_PRICE_INDEX_AFTER : 1);

/** Daily base rate per month so that a full month's open days add up to its target. */
const baseCache = new Map<string, number>();
function monthBase(month: string): number {
  const cached = baseCache.get(month);
  if (cached !== undefined) return cached;
  const target = MONTHLY_NET_SALES_TARGET[month];
  if (target === undefined) throw new Error(`No sales target for ${month}`);
  const from = startOfMonth(month) < SOFT_OPEN ? SOFT_OPEN : startOfMonth(month);
  const weight = daysBetween(from, endOfMonth(month)).reduce((sum, d) => sum + dayFactor(d), 0);
  const base = target / weight;
  baseCache.set(month, base);
  return base;
}

/** Expected (noise-free) net sales for a day — used to size inventory orders. */
export function expectedNetSales(day: IsoDay): number {
  if (day < SOFT_OPEN) return 0;
  return monthBase(monthKey(day)) * dayFactor(day);
}

/** Generates one POS Z-report per open day and posts it to the ledger. */
export function simulateSales(ledger: LedgerBuilder, rng: Random): DailySalesRecord[] {
  const records: DailySalesRecord[] = [];
  const feesByMonth = new Map<string, number>();

  for (const date of daysBetween(SOFT_OPEN, AS_OF)) {
    if (dayFactor(date) === 0) continue; // closed

    const net = Math.round(rng.jitter(expectedNetSales(date), 0.08));
    const retailShare = monthKey(date).endsWith('-12') ? DECEMBER_RETAIL_SHARE : SALES_MIX.retail;
    const foodShare = rng.jitter(SALES_MIX.food, 0.06);
    const retailCents = Math.round(net * rng.jitter(retailShare, 0.15));
    const foodCents = Math.round(net * foodShare);
    const beverageCents = net - foodCents - retailCents;

    const grossCents = Math.round(net / (1 - DISCOUNT_RATE));
    const discountCents = grossCents - net;
    // Whole-bean retail coffee is a grocery item and exempt from Texas sales tax.
    const salesTaxCents = Math.round((beverageCents + foodCents) * SALES_TAX_RATE);
    const total = net + salesTaxCents;

    const ticket = rng.jitter(AVG_TICKET_CENTS * priceIndex(date), 0.04);
    const transactions = Math.max(1, Math.round(net / ticket));
    const cardShare = rng.jitter(CARD_SHARE, 0.02);
    const cardCents = Math.round(total * cardShare);
    const cashCents = total - cardCents;
    const cardFeeCents = Math.round(cardCents * CARD_FEE_RATE + Math.round(transactions * cardShare) * CARD_FEE_PER_TX_CENTS);
    feesByMonth.set(monthKey(date), (feesByMonth.get(monthKey(date)) ?? 0) + cardFeeCents);

    const entryId = ledger.post({
      date, source: 'SALES', reference: `Z-${date}`,
      memo: `Daily sales – ${transactions} transactions`,
      lines: [
        { account: '1000', debit: total, memo: 'Card settlement + cash deposit' },
        { account: '4000', credit: beverageCents },
        { account: '4010', credit: foodCents },
        { account: '4020', credit: retailCents },
        { account: '2100', credit: salesTaxCents },
      ],
    });

    records.push({
      date, transactions, grossCents, discountCents, beverageCents, foodCents, retailCents,
      netCents: net, salesTaxCents, cardCents, cashCents, cardFeeCents, entryId,
    });
  }

  // Processor withdraws the month's fees on the last day of the month.
  for (const [month, fees] of feesByMonth) {
    const date = endOfMonth(month);
    if (date > AS_OF) continue;
    ledger.post({
      date, source: 'MERCHANT_FEES', reference: `BP-${month}`,
      memo: `Brightpay card processing fees – ${month}`,
      lines: [
        { account: '6700', debit: fees, vendor: 'pos' },
        { account: '1000', credit: fees },
      ],
    });
  }

  return records;
}

/** Monthly sales-tax returns: remitted to the Texas Comptroller by the 20th of the following month. */
export function remitSalesTax(ledger: LedgerBuilder, taxByMonth: Map<string, number>) {
  for (const [month, tax] of [...taxByMonth].sort()) {
    const due = salesTaxDueDate(month);
    if (due > AS_OF) continue;
    ledger.post({
      date: due, source: 'SALES_TAX', reference: `TX-STX-${month}`,
      memo: `Texas sales & use tax return – ${month}`,
      lines: [
        { account: '2100', debit: tax },
        { account: '1000', credit: tax },
      ],
    });
  }
}

export function salesTaxDueDate(month: string): IsoDay {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-20`;
}
