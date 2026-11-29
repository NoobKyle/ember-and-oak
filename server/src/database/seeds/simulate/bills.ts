import type { BillStatus } from '@ember/shared';
import type { OrderLineSpec } from '../catalog';
import type { AccountCode } from '../chartOfAccounts';
import { AS_OF } from '../constants';
import { addDays, type IsoDay } from '../dates';
import type { Random } from '../random';
import { TERMS_DAYS, vendorByKey } from '../vendors';
import type { LedgerBuilder } from './ledger';

export interface BillRecord {
  vendorKey: string;
  billNumber: string;
  description: string;
  issueDate: IsoDay;
  dueDate: IsoDay;
  amountCents: number;
  paidCents: number;
  paidOn: IsoDay | null;
  status: BillStatus;
  account: AccountCode;
  accrualEntryId: string;
  paymentEntryId: string | null;
  /** Itemized lines for purchase-order suppliers (from PO_START); null for single-line bills. */
  lines: OrderLineSpec[] | null;
}

export interface BillSpec {
  vendor: string;
  issueDate: IsoDay;
  amountCents: number;
  account: AccountCode;
  description: string;
  /** Override the payment date (null = left unpaid). */
  payOn?: IsoDay | null;
  lines?: OrderLineSpec[];
}

/** Bills from these vendors get stretched when cash is tight. */
const FLEXIBLE_VENDORS = new Set(['packaging', 'cleaning', 'marketing', 'accountant', 'syrups', 'espressoService']);
const CASH_CRUNCH = { from: '2026-01-08', to: '2026-02-25' };

/**
 * Bills that are still unpaid at AS_OF although they are past due. In the
 * story these were set aside during the October cash squeeze and then missed.
 */
const HELD_UNPAID: Array<{ vendor: string; from: IsoDay; to: IsoDay }> = [
  { vendor: 'packaging', from: '2026-10-01', to: '2026-10-20' },
  { vendor: 'cleaning', from: '2026-10-01', to: '2026-10-31' },
  { vendor: 'accountant', from: '2026-10-01', to: '2026-10-10' },
];

/**
 * Accounts-payable sub-ledger. Each bill posts an accrual on its issue date
 * (Dr expense/asset, Cr AP) and, once paid, a payment (Dr AP, Cr cash).
 */
export class BillBook {
  readonly bills: BillRecord[] = [];
  private readonly sequence = new Map<string, number>();
  private readonly heldUsed = new Set<number>();

  constructor(
    private readonly ledger: LedgerBuilder,
    private readonly rng: Random,
  ) {}

  add(spec: BillSpec): BillRecord | null {
    if (spec.issueDate > AS_OF) return null;
    const vendor = vendorByKey(spec.vendor);
    const termsDays = TERMS_DAYS[vendor.paymentTerms];
    const dueDate = vendor.paymentTerms === 'AUTOPAY' ? addDays(spec.issueDate, 12) : addDays(spec.issueDate, termsDays);

    const seq = (this.sequence.get(vendor.key) ?? 1000) + 1;
    this.sequence.set(vendor.key, seq);
    const billNumber = `${vendor.billPrefix}-${spec.issueDate.slice(2, 4)}${spec.issueDate.slice(5, 7)}-${seq}`;

    const payOn = spec.payOn !== undefined ? spec.payOn : this.plannedPayment(spec.vendor, spec.issueDate, dueDate, termsDays);
    const paid = payOn !== null && payOn <= AS_OF;

    const accrualEntryId = this.ledger.post({
      date: spec.issueDate, source: 'BILL', reference: billNumber,
      memo: `${vendor.name} – ${spec.description}`,
      lines: [
        { account: spec.account, debit: spec.amountCents, vendor: vendor.key },
        { account: '2000', credit: spec.amountCents, vendor: vendor.key },
      ],
    });

    const paymentEntryId = paid
      ? this.ledger.post({
          date: payOn, source: 'BILL_PAYMENT', reference: billNumber,
          memo: `Payment to ${vendor.name} – ${billNumber}`,
          lines: [
            { account: '2000', debit: spec.amountCents, vendor: vendor.key },
            { account: '1000', credit: spec.amountCents },
          ],
        })
      : null;

    const record: BillRecord = {
      vendorKey: vendor.key, billNumber, description: spec.description,
      issueDate: spec.issueDate, dueDate, amountCents: spec.amountCents,
      paidCents: paid ? spec.amountCents : 0, paidOn: paid ? payOn : null,
      status: paid ? 'PAID' : 'OPEN',
      account: spec.account, accrualEntryId, paymentEntryId, lines: spec.lines ?? null,
    };
    this.bills.push(record);
    return record;
  }

  private plannedPayment(vendorKey: string, issueDate: IsoDay, dueDate: IsoDay, termsDays: number): IsoDay | null {
    const heldIndex = HELD_UNPAID.findIndex((h) => h.vendor === vendorKey && issueDate >= h.from && issueDate <= h.to);
    if (heldIndex >= 0 && !this.heldUsed.has(heldIndex)) {
      this.heldUsed.add(heldIndex);
      return null;
    }
    if (termsDays === 0) return dueDate;
    if (FLEXIBLE_VENDORS.has(vendorKey) && dueDate >= CASH_CRUNCH.from && dueDate <= CASH_CRUNCH.to) {
      return addDays(dueDate, this.rng.int(8, 18)); // paid late
    }
    return addDays(dueDate, -this.rng.int(0, 3)); // weekly pay run, a few days early
  }
}
