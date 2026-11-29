import { allocateCents } from '@ember/shared';
import { addDays, weekday, type IsoDay } from './dates';
import { employeeSeeds, type EmployeeSeed } from './employees';
import type { PayrollRunRecord } from './simulate/payroll';

/**
 * Seed data for the HR module: schedules, timesheets, leave, employment
 * history, checklists and HR documents. All people and content are fictional.
 */

// ── Schedules ─────────────────────────────────────────────────────────────

interface ShiftPattern {
  days: number[]; // 0 = Sunday
  start: number; // minutes after midnight
  end: number;
  break: number;
  station: string;
}

const PATTERNS: Record<string, ShiftPattern[]> = {
  'EO-1002': [{ days: [1, 2, 3, 4, 5], start: 420, end: 960, break: 30, station: 'Office' }],
  'EO-1003': [{ days: [2, 3, 4, 5, 6], start: 360, end: 840, break: 30, station: 'Opening' }],
  'EO-1004': [{ days: [0, 1, 3, 5], start: 390, end: 780, break: 0, station: 'Bar' }],
  'EO-1005': [{ days: [0, 2, 4, 6], start: 720, end: 1080, break: 0, station: 'Closing' }],
  'EO-1006': [
    { days: [1, 3], start: 720, end: 1110, break: 0, station: 'Register' },
    { days: [4], start: 720, end: 1080, break: 0, station: 'Register' },
    { days: [5], start: 900, end: 1080, break: 0, station: 'Register' },
  ],
  'EO-1007': [{ days: [1, 3, 5], start: 330, end: 810, break: 0, station: 'Prep' }],
  'EO-1008': [{ days: [0, 6], start: 420, end: 840, break: 0, station: 'Bar' }],
};

/** Kwame covers the Thanksgiving week with long opening shifts (→ 40.5 h by Friday, overtime). */
const KWAME_HOLIDAY_WEEK: Record<IsoDay, Omit<ShiftPattern, 'days'>> = {
  '2026-11-23': { start: 360, end: 930, break: 30, station: 'Opening' },
  '2026-11-24': { start: 360, end: 960, break: 30, station: 'Opening' },
  '2026-11-25': { start: 330, end: 990, break: 30, station: 'Catering' },
  '2026-11-27': { start: 330, end: 1050, break: 30, station: 'Opening' },
  '2026-11-28': { start: 360, end: 840, break: 30, station: 'Opening' },
};

const CLOSED_DAYS = new Set(['2026-11-26']); // Thanksgiving
export const SCHEDULE_FROM: IsoDay = '2026-11-09'; // Monday
export const SCHEDULE_WEEKS = 4; // through Dec 6
export const PAID_PERIOD = { start: '2026-11-09', end: '2026-11-22' };
export const OPEN_PERIOD_START: IsoDay = '2026-11-23';

export interface ShiftSeed {
  key: string;
  employee: string;
  date: IsoDay;
  start: number;
  end: number;
  break: number;
  station: string;
}

export function buildShifts(): ShiftSeed[] {
  const shifts: ShiftSeed[] = [];
  for (let i = 0; i < SCHEDULE_WEEKS * 7; i++) {
    const date = addDays(SCHEDULE_FROM, i);
    if (CLOSED_DAYS.has(date)) continue;
    for (const [employee, patterns] of Object.entries(PATTERNS)) {
      if (employee === 'EO-1003' && date >= '2026-11-23' && date <= '2026-11-29') {
        const s = KWAME_HOLIDAY_WEEK[date];
        if (s) shifts.push({ key: `${employee}:${date}`, employee, date, ...s });
        continue;
      }
      for (const p of patterns) {
        if (p.days.includes(weekday(date))) shifts.push({ key: `${employee}:${date}`, employee, date, start: p.start, end: p.end, break: p.break, station: p.station });
      }
    }
  }
  // New seasonal hire: shadow shifts in his first week.
  for (const date of ['2026-12-07', '2026-12-08', '2026-12-10']) {
    shifts.push({ key: `EO-1009:${date}`, employee: 'EO-1009', date, start: 600, end: 960, break: 30, station: 'Bar' });
  }
  return shifts;
}

// ── Timesheets ────────────────────────────────────────────────────────────

export interface TimeEntrySeed {
  employee: string;
  shiftKey: string | null;
  date: IsoDay;
  clockIn: number;
  clockOut: number;
  break: number;
  status: 'APPROVED' | 'PENDING';
  approvedOn: IsoDay | null;
  inPaidRun: boolean;
  notes?: string;
}

const AMINA_SICK_DAY = '2026-11-18';
const AMARA_LATE = '2026-11-24';
const EMEKA_ABSENT = '2026-11-25';

/**
 * Timesheets for the last paid period reproduce each employee's paid hours
 * exactly (minutes allocated across their shifts). The open period carries
 * pending entries and the attendance cases.
 */
export function buildTimeEntries(shifts: ShiftSeed[], runs: PayrollRunRecord[], businessDate: IsoDay): TimeEntrySeed[] {
  const entries: TimeEntrySeed[] = [];
  const paidRun = runs.find((r) => r.periodStart === PAID_PERIOD.start);
  const jitter = (i: number) => [-4, -2, 0, 1, 3, -1, 2][i % 7]!;

  if (paidRun) {
    for (const item of paidRun.items) {
      const mine = shifts.filter((s) => s.employee === item.employeeNumber && s.date >= PAID_PERIOD.start && s.date <= PAID_PERIOD.end)
        .filter((s) => !(s.employee === 'EO-1006' && s.date === AMINA_SICK_DAY));
      const emp = employeeSeeds.find((e) => e.employeeNumber === item.employeeNumber)!;
      if (emp.payType !== 'HOURLY' || mine.length === 0) continue;
      const parts = allocateCents(item.regularMinutes + item.overtimeMinutes, mine.map((s) => s.end - s.start - s.break));
      mine.forEach((s, i) => {
        const clockIn = s.start + jitter(i);
        entries.push({
          employee: s.employee, shiftKey: s.key, date: s.date, clockIn, clockOut: clockIn + parts[i]! + s.break, break: s.break,
          status: 'APPROVED', approvedOn: addDays(PAID_PERIOD.end, 1), inPaidRun: true,
        });
      });
    }
  }

  const open = shifts.filter((s) => s.date >= OPEN_PERIOD_START && s.date <= businessDate && s.employee !== 'EO-1002');
  open.forEach((s, i) => {
    if (s.employee === 'EO-1007' && s.date === EMEKA_ABSENT) return; // no-show, no punch
    const late = s.employee === 'EO-1005' && s.date === AMARA_LATE;
    const exact = s.employee === 'EO-1003'; // Kwame's holiday week as scheduled
    const clockIn = s.start + (late ? 18 : exact ? 0 : jitter(i));
    const clockOut = s.end + (exact ? 0 : jitter(i + 3));
    const approved = s.date <= '2026-11-24';
    entries.push({
      employee: s.employee, shiftKey: s.key, date: s.date, clockIn, clockOut, break: s.break,
      status: approved ? 'APPROVED' : 'PENDING', approvedOn: approved ? '2026-11-25' : null, inPaidRun: false,
      notes: late ? 'Bus delay, called ahead' : undefined,
    });
  });
  return entries;
}

// ── Leave ─────────────────────────────────────────────────────────────────

export const leaveSeeds = [
  { employee: 'EO-1004', type: 'VACATION', start: '2026-12-22', end: '2026-12-24', hours: 19, status: 'PENDING', reason: 'Family visit in Houston', created: '2026-11-20' },
  { employee: 'EO-1005', type: 'PERSONAL', start: '2026-12-05', end: '2026-12-05', hours: 6, status: 'PENDING', reason: 'Graduation ceremony', created: '2026-11-24' },
  { employee: 'EO-1006', type: 'SICK', start: '2026-11-18', end: '2026-11-18', hours: 6, status: 'APPROVED', reason: 'Flu', created: '2026-11-18', decided: '2026-11-18', note: 'Feel better. Shift covered by Kwame.' },
  { employee: 'EO-1002', type: 'VACATION', start: '2027-01-04', end: '2027-01-06', hours: 24, status: 'APPROVED', reason: 'Post-holiday break', created: '2026-11-02', decided: '2026-11-03', note: 'Approved; Kwame covers ordering.' },
  { employee: 'EO-1008', type: 'UNPAID', start: '2026-11-28', end: '2026-11-28', hours: 7, status: 'DENIED', reason: 'Concert in Austin', created: '2026-11-10', decided: '2026-11-11', note: 'Black Friday weekend is a blackout date per the handbook. Happy to look at another weekend.' },
] as const;

// ── Employment history ────────────────────────────────────────────────────

export interface EventSeed {
  employee: string;
  type: string;
  date: IsoDay;
  summary: string;
  from?: unknown;
  to?: unknown;
  reason?: string;
}

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const payText = (e: EmployeeSeed, cents: number) => (e.payType === 'SALARY' ? `${money(cents).replace('.00', '')}/yr` : `${money(cents)}/hr`);

export function buildEvents(): EventSeed[] {
  const events: EventSeed[] = [];
  for (const e of employeeSeeds) {
    if (e.status === 'ONBOARDING') continue;
    events.push({
      employee: e.employeeNumber, type: 'HIRE', date: e.hireDate,
      summary: e.payType === 'OWNER_DRAW' ? `Founded the company as ${e.jobTitle}` : `Hired as ${e.jobTitle} at ${payText(e, e.rates[0]!.cents)}`,
      to: { jobTitle: e.jobTitle, payRateCents: e.rates[0]!.cents, employmentType: e.employmentType },
    });
    e.rates.slice(1).forEach((r, i) => {
      const prev = e.rates[i]!.cents;
      events.push({
        employee: e.employeeNumber, type: 'COMPENSATION_CHANGE', date: r.from,
        summary: `Pay raised from ${payText(e, prev)} to ${payText(e, r.cents)}`,
        from: { payRateCents: prev }, to: { payRateCents: r.cents }, reason: 'Annual review',
      });
    });
    if (e.lastReviewOn) {
      events.push({ employee: e.employeeNumber, type: 'REVIEW', date: e.lastReviewOn, summary: 'Performance review completed', reason: REVIEWS[e.employeeNumber]?.rating });
    }
  }
  return events;
}

// ── Documents ─────────────────────────────────────────────────────────────

export const REVIEWS: Record<string, { rating: string; strengths: string; growth: string; goals: string[] }> = {
  'EO-1002': {
    rating: 'Exceeds expectations', strengths: 'Took over vendor ordering and cut packaging waste; strong at coaching new baristas.',
    growth: 'Delegate more of the closing paperwork so she can focus on scheduling.', goals: ['Own the weekly labor-vs-sales report', 'Complete a payroll basics course'],
  },
  'EO-1003': {
    rating: 'Exceeds expectations', strengths: 'Consistent espresso quality and calm leadership during the morning rush.',
    growth: 'Write down opening procedures so any supervisor can follow them.', goals: ['Train a second opener', 'Lead the spring menu tasting'],
  },
  'EO-1004': {
    rating: 'Meets expectations', strengths: 'Guests ask for her by name; reliable on Sunday opens.',
    growth: 'Latte art consistency on busy mornings.', goals: ['Complete advanced milk texturing training'],
  },
  'EO-1005': {
    rating: 'Meets expectations', strengths: 'Fast on register and great at upselling pastries.',
    growth: 'Punctuality on afternoon shifts (see October verbal warning).', goals: ['No late arrivals for 60 days', 'Cross-train on closing checklist'],
  },
  'EO-1006': {
    rating: 'Meets expectations', strengths: 'Careful with allergen questions; keeps the register area spotless.',
    growth: 'Speed during the lunch peak.', goals: ['Shadow Kwame on two peak shifts'],
  },
  'EO-1007': {
    rating: 'Exceeds expectations', strengths: 'Spotted the failing ice machine compressor before it quit entirely.',
    growth: 'Log maintenance in the system the same day.', goals: ['Own the preventive maintenance calendar'],
  },
};

export function reviewBody(name: string, title: string, date: IsoDay, reviewer: string, r: (typeof REVIEWS)[string]) {
  return `# Performance Review: ${name}

**Position:** ${title}
**Review date:** ${date}
**Reviewer:** ${reviewer}
**Overall rating:** ${r.rating}

## Strengths
${r.strengths}

## Areas for growth
${r.growth}

## Goals for the next review
${r.goals.map((g) => `- ${g}`).join('\n')}

Employee comments: "Thanks for the feedback."

*Fictional document for a simulated business.*
`;
}

export const DISCIPLINARY = {
  employee: 'EO-1005',
  date: '2026-10-14',
  title: 'Documented Verbal Warning: Punctuality',
  body: `# Documented Verbal Warning

**Employee:** Amara Okonkwo (EO-1005), Barista
**Date:** October 14, 2026
**Issued by:** Kwame Mensah, Shift Supervisor; witnessed by Wanjiru Kamau

## Concern
Three arrivals more than 10 minutes after shift start in the past four weeks (Sept 22, Oct 1, Oct 11), which left the afternoon bar short-staffed during the school pickup rush.

## Expectations
Arrive in time to clock in at the scheduled start. If running late, call the shift supervisor before the shift begins.

## Support offered
Schedule moved to start at 12:00 instead of 11:30 to fit the employee's class schedule.

## Next steps
Punctuality will be reviewed at the next performance review. Further late arrivals may lead to a written warning per the handbook's corrective action policy.

Employee acknowledgment: signed October 14, 2026.

*Fictional document for a simulated business.*
`,
};

export function trainingBody(name: string, course: string, provider: string, completed: IsoDay, expires: IsoDay | null) {
  return `# Training Record

**Employee:** ${name}
**Course:** ${course}
**Provider:** ${provider}
**Completed:** ${completed}${expires ? `  \n**Valid until:** ${expires}` : ''}

Certificate copy kept on file.

*Fictional document for a simulated business.*
`;
}

export function onboardingRecordBody(name: string, number: string, start: IsoDay) {
  return `# New-Hire Paperwork Record

**Employee:** ${name} (${number})
**Start date:** ${start}

- Form I-9: identity and work authorization verified within 3 business days. Copies stored in the locked HR file.
- Form W-4: on file with the payroll provider.
- Direct deposit: set up with the payroll provider.
- Emergency contact: recorded in the employee profile.

No personal identifiers are stored in this system.

*Fictional document for a simulated business.*
`;
}

/** Deterministic onboarding completion dates spread over the first two weeks. */
export const onboardingDate = (hire: IsoDay, i: number): IsoDay => addDays(hire, Math.min(13, [0, 0, 1, 0, 6, 0, 3, 0][i] ?? i));
