import { describe, expect, it } from 'vitest';
import { nextPeriodTitle } from '../../src/services/compliance/calendar';
import { isBusinessDay, nextByRecurrence, nextFilingDue, reminderStage, rollToBusinessDay } from '../../src/services/compliance/schedule';

describe('business-day roll', () => {
  it('moves weekend deadlines to Monday', () => {
    expect(rollToBusinessDay('2026-12-20')).toBe('2026-12-21'); // Sunday
    expect(rollToBusinessDay('2026-10-31')).toBe('2026-11-02'); // Saturday
    expect(rollToBusinessDay('2026-12-15')).toBe('2026-12-15'); // Tuesday stays
  });
  it('skips federal holidays, including a holiday after a weekend', () => {
    expect(isBusinessDay('2026-11-26')).toBe(false); // Thanksgiving
    expect(rollToBusinessDay('2026-11-26')).toBe('2026-11-27');
    expect(rollToBusinessDay('2027-01-16')).toBe('2027-01-19'); // Sat → Sun → MLK Day → Tue
  });
});

describe('next filing due date', () => {
  it('monthly sales tax is due the 20th of the next month, rolled forward', () => {
    expect(nextFilingDue('DAY_20', '2026-11-20')).toBe('2026-12-21'); // Dec 20, 2026 is a Sunday
    // A rolled date maps back to its nominal day before stepping forward.
    expect(nextFilingDue('DAY_20', '2026-12-21')).toBe('2027-01-20');
  });
  it('monthly 941 deposits fall on the 15th', () => {
    expect(nextFilingDue('DAY_15', '2026-11-16')).toBe('2026-12-15'); // Nov 15 was a Sunday
    expect(nextFilingDue('DAY_15', '2027-01-15')).toBe('2027-02-16'); // Feb 15, 2027 is Presidents Day
  });
  it('quarterly reports are due the last day of the month after the quarter', () => {
    expect(nextFilingDue('QUARTER_END_PLUS_1', '2026-11-02')).toBe('2027-02-01'); // Oct 31 (Sat) → Jan 31 (Sun) → Feb 1
    expect(nextFilingDue('QUARTER_END_PLUS_1', '2027-02-01')).toBe('2027-04-30');
    expect(nextFilingDue('QUARTER_END_PLUS_1', '2027-04-30')).toBe('2027-08-02'); // Jul 31, 2027 is a Saturday
  });
  it('annual filings keep their month and day', () => {
    expect(nextFilingDue('ANNUAL_FIXED', '2026-05-15')).toBe('2027-05-17'); // May 15, 2027 is a Saturday
    expect(nextByRecurrence('BIENNIAL', '2025-05-25')).toBe('2027-05-25');
    expect(nextByRecurrence('ANNUAL', '2028-02-29')).toBe('2029-02-28');
  });
  it('names the next period', () => {
    expect(nextPeriodTitle('Texas sales & use tax return – Nov 2026', 'MONTHLY')).toBe('Texas sales & use tax return – Dec 2026');
    expect(nextPeriodTitle('Federal tax deposit (Form 941) – Dec 2026', 'MONTHLY')).toBe('Federal tax deposit (Form 941) – Jan 2027');
    expect(nextPeriodTitle('TWC employer quarterly report – Q4 2026', 'QUARTERLY')).toBe('TWC employer quarterly report – Q1 2027');
    expect(nextPeriodTitle('Texas franchise tax no-tax-due report – 2027', 'ANNUAL')).toBe('Texas franchise tax no-tax-due report – 2028');
  });
});

describe('reminder stages', () => {
  const today = '2026-11-27';
  it('steps from none to upcoming, due soon, due today and overdue', () => {
    expect(reminderStage('2027-01-30', today, 60)).toBe('NONE'); // 64 days out
    expect(reminderStage('2027-01-26', today, 60)).toBe('UPCOMING'); // 60 days: first reminder
    expect(reminderStage('2026-12-12', today, 60)).toBe('UPCOMING'); // 15 days
    expect(reminderStage('2026-12-11', today, 60)).toBe('DUE_SOON'); // 14 days
    expect(reminderStage('2026-11-28', today, 60)).toBe('DUE_SOON');
    expect(reminderStage(today, today, 60)).toBe('DUE_TODAY');
    expect(reminderStage('2026-11-26', today, 60)).toBe('OVERDUE');
  });
  it('honors a shorter due-soon window', () => {
    expect(reminderStage('2026-12-05', today, 30, 7)).toBe('UPCOMING');
    expect(reminderStage('2026-12-04', today, 30, 7)).toBe('DUE_SOON');
  });
});
