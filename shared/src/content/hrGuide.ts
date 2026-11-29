/**
 * Plain-language HR explanations shown beside the figures they describe.
 * Educational context for a fictional company, not legal, payroll or tax advice.
 */
export const HR_GUIDE = {
  grossVsNet: {
    title: 'Gross vs. net pay',
    body:
      'Gross pay is what an employee earns before anything is taken out: hours × rate (plus overtime) or the salary for the period. ' +
      'Net pay is what reaches their bank account after withholding, here Social Security and Medicare (7.65%) and a federal income-tax estimate. Texas has no state income tax.',
  },
  employerCosts: {
    title: 'Employer payroll expenses',
    body:
      'The business pays taxes on top of wages: a matching 7.65% Social Security and Medicare share, federal unemployment (FUTA, 0.6% of the first $7,000 per person each year) and Texas unemployment (SUTA, 2.7% new-employer rate on the first $9,000). ' +
      'These are business expenses. They are not taken from the employee’s pay.',
  },
  classifications: {
    title: 'Employee classifications',
    body:
      'Full-time vs. part-time is a scheduling and benefits distinction. Exempt vs. non-exempt is legal: non-exempt employees must be paid overtime; exempt employees are salaried above a threshold and do certain kinds of work. ' +
      'Everyone here is a W-2 employee; independent contractors (1099) set their own hours and are not on payroll.',
  },
  overtime: {
    title: 'Overtime',
    body:
      'Non-exempt employees earn 1.5× their hourly rate for hours over 40 in a workweek. Texas follows the federal rule (no daily overtime). Each Monday–Sunday week is counted separately, even inside a two-week pay period.',
  },
  benefits: {
    title: 'Employee benefits',
    body:
      'Ember & Oak offers a free shift drink, 50% off food, a pooled tip share, paid sick time (1 hour per 30 worked), one week of paid vacation after a year for full-time staff, and a paid food-handler course. ' +
      'Benefits cost money but reduce turnover, which is expensive in a cafe.',
  },
  onboarding: {
    title: 'Onboarding',
    body:
      'Onboarding turns a hire into a productive teammate: paperwork (I-9, W-4), an employment agreement, handbook acknowledgment, food-safety certification and bar training. ' +
      'A consistent checklist means nothing is missed and the first shifts go smoothly.',
  },
  retention: {
    title: 'Employee retention',
    body:
      'Replacing a barista costs hiring time, training hours and slower service while they learn, often several weeks of wages. ' +
      'Regular reviews, predictable schedules, fair raises and approving time off promptly are the cheapest retention tools a small cafe has.',
  },
} as const;

export type HrGuideTopic = keyof typeof HR_GUIDE;

export const HR_PAYROLL_DISCLAIMER =
  'Payroll in this application is an educational simulation for a fictional company. Withholding and tax amounts are simplified estimates, not actual tax filing calculations or advice.';
