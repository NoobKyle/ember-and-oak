/**
 * Plain-language explanations for the Operations and Legal & Compliance areas.
 * Educational context for a fictional company. Not legal, tax or insurance advice.
 */
export const OPERATIONS_GUIDE = {
  whySops: {
    title: 'Why businesses keep SOPs',
    body:
      'A standard operating procedure writes down the one agreed way to do a recurring job: open the store, count a drawer, receive a delivery. ' +
      'It makes quality consistent no matter who is on shift, speeds up training, and gives a manager something objective to coach against. When something goes wrong, the SOP is where the fix is recorded so it does not happen again.',
  },
  sopRevisions: {
    title: 'Revisions and approval',
    body:
      'Each change to an SOP is a new numbered revision. A draft is written, submitted for review, and approved by a manager before it takes effect; the previous revision is kept as superseded rather than overwritten. ' +
      'That history shows what staff were told to do on any given date, which matters after an incident or during an inspection. Every SOP also has a scheduled review so it does not quietly go stale.',
  },
  temperatureLogs: {
    title: 'Temperature and equipment logs',
    body:
      'Cold-holding food safely generally means 41°F or below, and frozen product at 0°F or below. Recording readings twice a day proves that, and catches a failing door gasket or compressor before product is lost. ' +
      'An out-of-range reading should lead to an action: check the product, adjust or move it, and raise a maintenance request. Confirm the current rules with your local health authority.',
  },
  incidentDocumentation: {
    title: 'Incident documentation',
    body:
      'Write an incident up while memories are fresh: what happened, when and where, who was involved or saw it, and what was done immediately. ' +
      'A factual record supports insurance and workers’ compensation claims, protects the business if a dispute arises later, and shows patterns. Every report should end in a corrective action, often an SOP change, and a follow-up to check it worked.',
  },
  maintenanceWorkflow: {
    title: 'Maintenance workflow',
    body:
      'A request moves from open, to assigned (a technician or service vendor), to in progress, sometimes waiting for parts, to resolved, and finally closed once a manager confirms the fix. ' +
      'Resolving records the cost: a vendor invoice posts to Repairs & Maintenance (6400) when it is approved in Payables. Repairs that keep equipment running are expenses; upgrades that extend its life would be capitalized as fixed assets.',
  },
  contracts: {
    title: 'Why contracts matter',
    body:
      'A contract sets out what each party promised, what it costs, how long it lasts and how to get out. The dates are where businesses get caught: many agreements renew automatically unless written notice is given 30–90 days before the end. ' +
      'Tracking the notice deadline, not just the expiry, keeps the decision to renew in the owner’s hands. Signed copies belong in the document library, linked to the contract.',
  },
  licensesPermits: {
    title: 'Business licenses and permits',
    body:
      'Licenses and permits are the government’s permission to operate a particular activity at a particular place. For a Dallas cafe that typically includes a state sales tax permit, a city food establishment permit, a certificate of occupancy for the space, and food manager and food handler certifications for staff. ' +
      'The examples here are fictional; actual requirements, fees and renewal cycles must be verified with the Texas Comptroller, the City of Dallas, the Texas Department of State Health Services and other relevant authorities.',
  },
  insuranceCoverage: {
    title: 'Insurance coverage',
    body:
      'A business owner’s policy bundles general liability (injuries to customers, damage to others’ property), commercial property (equipment, stock and improvements) and business income (lost profit while closed after a covered loss). ' +
      'Workers’ compensation covers employee injuries; in Texas most private employers may choose whether to carry it, but opting out has notice duties and legal consequences. Limits, deductibles and exclusions decide what a policy actually pays, so review them at every renewal with a licensed agent.',
  },
  complianceDeadlines: {
    title: 'Compliance deadlines',
    body:
      'Filing deadlines (sales tax, payroll tax, franchise tax, wage reports) recur on fixed rules, and a deadline that falls on a weekend or federal holiday generally moves to the next business day. ' +
      'Missing one usually costs a penalty and interest, sometimes the permit itself. A single calendar with reminders 30, 14 and 7 days out, plus a record of each confirmation number, is the simplest defense. Always confirm due dates with the agency.',
  },
  riskManagement: {
    title: 'Risk management',
    body:
      'Risk management is deciding, for each thing that could go wrong, whether to avoid it, reduce it, transfer it or accept it. SOPs, checklists and training reduce risk; insurance and contracts transfer it; an emergency fund accepts what is left. ' +
      'The records in this area are the evidence: they show an inspector, insurer, lender or court that the business took reasonable care.',
  },
  disclaimer: {
    title: 'About these records',
    body:
      'Every record in Legal & Compliance is a fictional example for a fictional company. Requirements differ by city, county, industry and size and change over time. ' +
      'Verify actual obligations with the appropriate authorities (Texas Secretary of State, Texas Comptroller, City of Dallas, DSHS, IRS, Texas Workforce Commission) and a qualified attorney, accountant or licensed insurance agent.',
  },
} as const;

export type OperationsGuideKey = keyof typeof OPERATIONS_GUIDE;

export const LEGAL_DISCLAIMER =
  'Fictional example records for a fictional company. Actual requirements must be verified with the appropriate authorities (Texas SOS, Texas Comptroller, City of Dallas, DSHS, IRS, TWC) and qualified advisers.';
