import { formatCents } from '@ember/shared';

/**
 * Fictional HR document templates. Text is illustrative for a fictional Texas
 * company and is not legal advice.
 */

export interface AgreementInput {
  company: { legalName: string; addressLine1: string; addressLine2?: string | null; city: string; state: string; postalCode: string };
  employee: { firstName: string; lastName: string; employeeNumber: string; jobTitle: string; employmentType: string; payType: string; payRateCents: number; flsaStatus: string };
  department: string | null;
  manager: string | null;
  startDate: string;
  signedBy: string;
}

const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function payDescription(e: { payType: string; payRateCents: number }) {
  if (e.payType === 'SALARY') return `${formatCents(e.payRateCents)} per year, paid biweekly`;
  if (e.payType === 'HOURLY') return `${formatCents(e.payRateCents)} per hour, paid biweekly`;
  return 'Owner distributions (not on payroll)';
}

export function employmentAgreement(i: AgreementInput): string {
  const e = i.employee;
  const type = e.employmentType === 'FULL_TIME' ? 'full-time' : e.employmentType === 'SEASONAL' ? 'seasonal' : 'part-time';
  return `# Employment Agreement

**${i.company.legalName}** ("the Company"), ${i.company.addressLine1}${i.company.addressLine2 ? `, ${i.company.addressLine2}` : ''}, ${i.company.city}, ${i.company.state} ${i.company.postalCode}, and **${e.firstName} ${e.lastName}** ("the Employee") agree as follows.

## 1. Position
The Employee is hired as **${e.jobTitle}** (employee ID ${e.employeeNumber})${i.department ? ` in the ${i.department} department` : ''}, reporting to ${i.manager ?? 'the General Manager'}. This is a ${type}, ${e.flsaStatus === 'EXEMPT' ? 'overtime-exempt' : 'non-exempt (overtime-eligible)'} position. The start date is ${longDate(i.startDate)}.

## 2. Compensation
${payDescription(e)}. ${e.flsaStatus === 'EXEMPT' ? 'This salaried position is exempt from overtime.' : 'Hours over 40 in a Monday–Sunday workweek are paid at 1.5× the hourly rate.'} Tips are pooled and distributed per the Employee Handbook.

## 3. Schedule
Schedules are posted at least one week in advance. Shifts may begin as early as 5:30 AM. Time is recorded on the POS time clock; approved timesheets are the basis for pay.

## 4. Benefits
Free shift drink, 50% off food, paid sick time accrued at 1 hour per 30 hours worked, and a paid food-handler certification course.${e.employmentType === 'FULL_TIME' ? ' One week of paid vacation after twelve months of service.' : ''}

## 5. Policies
The Employee agrees to follow the Employee Handbook, including food-safety, cash-handling and conduct policies, and to complete the onboarding checklist before the first unsupervised shift.

## 6. At-will employment
Employment is at will: either party may end it at any time, with or without cause or notice. Two weeks' notice is appreciated.

## 7. Confidentiality
Recipes, supplier pricing and financial information are confidential.

Signed for the Company: ${i.signedBy}, ${longDate(i.startDate)}

Employee signature: ______________________

*Fictional document for a simulated business.*
`;
}

export const JOB_DESCRIPTIONS: Array<{ title: string; summary: string; duties: string[]; requirements: string[]; reportsTo: string }> = [
  {
    title: 'Assistant Manager',
    reportsTo: 'Owner / General Manager',
    summary: 'Runs daily operations alongside the owner: staffing, ordering, vendor relationships and team development.',
    duties: ['Build weekly schedules within the labor budget', 'Approve timesheets and time-off requests', 'Place and receive vendor orders; check invoices', 'Train and coach staff; lead monthly team meetings', 'Close out the day: cash counts, deposits, sales reports'],
    requirements: ['2+ years of cafe or restaurant supervision', 'Certified Food Protection Manager', 'Comfortable with POS reports and spreadsheets'],
  },
  {
    title: 'Shift Supervisor',
    reportsTo: 'Assistant Manager',
    summary: 'Leads the bar during a shift: quality, speed of service and team coordination.',
    duties: ['Open or close the store following the checklist', 'Dial in espresso each morning and monitor drink quality', 'Assign stations and breaks', 'Resolve guest issues', 'Count tills and record temperature logs'],
    requirements: ['1+ year as a barista', 'Texas food handler card', 'Availability for 5:30 AM opens'],
  },
  {
    title: 'Barista',
    reportsTo: 'Shift Supervisor',
    summary: 'Prepares espresso drinks, brewed coffee and tea to recipe and gives every guest a warm welcome.',
    duties: ['Prepare drinks to recipe and pull consistent shots', 'Take orders and payments accurately', 'Keep the bar, condiments and dining room clean', 'Restock cups, milk and pastries'],
    requirements: ['Texas food handler card (provided within 30 days)', 'Able to stand for long shifts and lift 40 lb'],
  },
  {
    title: 'Weekend Barista',
    reportsTo: 'Shift Supervisor',
    summary: 'Covers Saturday and Sunday peaks with the same responsibilities as a Barista.',
    duties: ['Same duties as Barista', 'Support weekend brunch rush and patio service'],
    requirements: ['Weekend availability', 'Texas food handler card'],
  },
  {
    title: 'Operations Assistant',
    reportsTo: 'Assistant Manager',
    summary: 'Keeps the back of house running: receiving, inventory counts, cleaning schedules and equipment care.',
    duties: ['Receive deliveries and check against packing slips', 'Run weekly inventory counts', 'Clean and descale equipment on schedule', 'Report maintenance issues and track repairs'],
    requirements: ['Organized and detail-oriented', 'Able to lift 50 lb', 'Texas food handler card'],
  },
];

export function jobDescriptionBody(j: (typeof JOB_DESCRIPTIONS)[number]): string {
  return `# ${j.title}

**Reports to:** ${j.reportsTo}

${j.summary}

## Responsibilities
${j.duties.map((d) => `- ${d}`).join('\n')}

## Requirements
${j.requirements.map((r) => `- ${r}`).join('\n')}

*Fictional document for a simulated business.*
`;
}

export const HANDBOOK_BODY = `# Ember & Oak Employee Handbook (v2, January 2026)

## Welcome
We are a neighborhood coffee house. Every guest should leave a little better than they arrived.

## Scheduling and time
- Schedules are posted one week ahead. Swap shifts only with manager approval.
- Clock in no more than 5 minutes early. Arrivals more than 7 minutes after shift start are recorded as late.
- Overtime must be approved in advance.

## Time off
- Request vacation at least two weeks ahead in the app.
- Paid sick time accrues at 1 hour per 30 hours worked. Call the shift supervisor before your shift if you are sick.
- Black Friday weekend and December 20–24 are blackout dates for vacation.

## Tips
Card and cash tips are pooled daily and split by hours worked among front-of-house staff.

## Food safety
- Every team member holds a current Texas food handler card.
- Wash hands on entry, after breaks and between tasks. Log refrigeration temperatures at open, noon and close.

## Conduct
Respect guests and each other. Harassment and discrimination are not tolerated. Report concerns to the Assistant Manager or Owner.

## Cash handling
Tills are counted by two people at open and close. Variances over $5 are documented.

## Corrective action
Concerns are addressed with a conversation first, then a documented verbal warning, then a written warning, before further action.

*Fictional document for a simulated business.*
`;

export const ONBOARDING_TEMPLATE: Array<{ key: string; title: string; description: string; required: boolean }> = [
  { key: 'i9', title: 'Form I-9 identity and work authorization verified', description: 'Review original documents within 3 business days of start. Record "on file" only.', required: true },
  { key: 'w4', title: 'Form W-4 on file', description: 'Federal withholding elections. Texas has no state form.', required: true },
  { key: 'direct_deposit', title: 'Direct deposit set up', description: 'Bank details entered in the payroll provider (not stored here).', required: true },
  { key: 'pos_login', title: 'POS and time-clock login created', description: 'Personal PIN for clocking in and register access.', required: true },
  { key: 'food_handler', title: 'Food handler course enrolled', description: 'Texas-accredited course; certificate due within 30 days.', required: true },
  { key: 'tour', title: 'Store tour and safety walkthrough', description: 'Fire exits, first aid kit, chemical storage, walk-in safety.', required: true },
  { key: 'bar_training', title: 'Bar training plan scheduled', description: 'Three shadow shifts with the shift supervisor.', required: false },
  { key: 'uniform', title: 'Aprons and name tag issued', description: '', required: false },
];

export const OFFBOARDING_TEMPLATE: Array<{ key: string; title: string; description: string; required: boolean }> = [
  { key: 'final_pay', title: 'Final paycheck scheduled', description: 'Texas: within 6 days if discharged, next regular payday if resigned.', required: true },
  { key: 'pos_access', title: 'POS, time-clock and alarm codes disabled', description: '', required: true },
  { key: 'keys', title: 'Keys and aprons returned', description: '', required: true },
  { key: 'schedule', title: 'Removed from future schedules', description: 'Future shifts are removed automatically on termination.', required: true },
  { key: 'exit_interview', title: 'Exit conversation held', description: 'Optional; notes kept in the employee file.', required: false },
  { key: 'records', title: 'Personnel file closed and retained', description: 'Keep payroll records for at least 4 years.', required: true },
];
