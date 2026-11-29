import { randomUUID } from 'node:crypto';
import type { JournalSource } from '@ember/shared';
import type { IsoDay } from '../dates';
import { CHART_OF_ACCOUNTS, type AccountCode } from '../chartOfAccounts';

export interface LineInput {
  account: AccountCode;
  debit?: number;
  credit?: number;
  memo?: string;
  vendor?: string; // vendor key
  employee?: string; // employee number
}

export interface EntryInput {
  date: IsoDay;
  memo: string;
  source: JournalSource;
  reference?: string;
  lines: LineInput[];
}

export interface PostedEntry extends EntryInput {
  id: string;
  seq: number;
}

const KNOWN_CODES = new Set(CHART_OF_ACCOUNTS.map((a) => a.code));

/**
 * Collects double-entry journal entries. Every entry must balance and use
 * whole, non-negative cent amounts; violations throw immediately so the
 * simulation can never produce an inconsistent ledger.
 */
export class LedgerBuilder {
  private readonly entries: PostedEntry[] = [];

  post(input: EntryInput): string {
    let debits = 0;
    let credits = 0;
    for (const line of input.lines) {
      if (!KNOWN_CODES.has(line.account)) throw new Error(`Unknown account ${line.account} in "${input.memo}"`);
      const d = line.debit ?? 0;
      const c = line.credit ?? 0;
      if (!Number.isInteger(d) || !Number.isInteger(c) || d < 0 || c < 0) {
        throw new Error(`Non-integer or negative amount in "${input.memo}" (${input.date})`);
      }
      if ((d > 0) === (c > 0)) throw new Error(`Line must be either debit or credit in "${input.memo}"`);
      debits += d;
      credits += c;
    }
    if (debits !== credits) {
      throw new Error(`Unbalanced entry "${input.memo}" on ${input.date}: debits ${debits} ≠ credits ${credits}`);
    }
    if (debits === 0) throw new Error(`Empty entry "${input.memo}" on ${input.date}`);

    const id = randomUUID();
    this.entries.push({ ...input, id, seq: this.entries.length });
    return id;
  }

  /** Entries in posting order: by date, then by the order they were posted. */
  all(): PostedEntry[] {
    return [...this.entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
  }

  /** Balance (debit-positive) of an account, optionally up to and including a date. */
  balance(account: AccountCode, through?: IsoDay): number {
    let total = 0;
    for (const e of this.entries) {
      if (through && e.date > through) continue;
      for (const l of e.lines) if (l.account === account) total += (l.debit ?? 0) - (l.credit ?? 0);
    }
    return total;
  }

  /** End-of-day balances for an account across every day that has activity. */
  dailyBalances(account: AccountCode): Array<{ date: IsoDay; balance: number }> {
    const byDay = new Map<IsoDay, number>();
    for (const e of this.entries) {
      for (const l of e.lines) {
        if (l.account !== account) continue;
        byDay.set(e.date, (byDay.get(e.date) ?? 0) + (l.debit ?? 0) - (l.credit ?? 0));
      }
    }
    let running = 0;
    return [...byDay.keys()].sort().map((date) => {
      running += byDay.get(date)!;
      return { date, balance: running };
    });
  }
}

export const cents = (n: number): number => Math.round(n);
