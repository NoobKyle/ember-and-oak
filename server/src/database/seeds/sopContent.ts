/**
 * Fictional standard operating procedures for Ember & Oak. Each step, material or duty may carry
 * `since`, the revision that introduced it, so earlier revisions can be rebuilt for the history.
 */
import type { IsoDay } from './dates';

type Versioned<T> = T & { since?: number };
export interface SopRevisionSeed {
  revision: number;
  author: string; // employee number
  changeSummary: string;
  /** Approved revisions have an approver and effective date; the last may be IN_REVIEW or DRAFT. */
  status: 'APPROVED' | 'IN_REVIEW' | 'DRAFT';
  approver?: string;
  effectiveOn?: IsoDay;
  submittedOn?: IsoDay;
  purpose?: string; // override for this revision
}

export interface SopSeed {
  key: string;
  title: string;
  department: 'MGMT' | 'BAR' | 'OPS';
  owner: string;
  reviewIntervalMonths: number;
  purpose: string;
  scope: string;
  responsibilities: Versioned<{ role: string; duty: string }>[];
  materials: Versioned<{ item: string }>[];
  steps: Versioned<{ text: string; note?: string }>[];
  revisions: SopRevisionSeed[];
  /** Override the computed next review date (e.g. to make a review overdue). */
  nextReviewOn?: IsoDay;
}

const TENDAI = 'EO-1001';
const WANJIRU = 'EO-1002';
const KWAME = 'EO-1003';
const EMEKA = 'EO-1007';

export const SOP_SEEDS: SopSeed[] = [
  {
    key: 'opening', title: 'Store opening', department: 'BAR', owner: KWAME, reviewIntervalMonths: 12,
    purpose: 'Open the cafe safely and on time so the first customer at 6:30 a.m. gets the same drink quality as the last one at close.',
    scope: 'Every opening shift, Monday–Sunday. Applies to the opening supervisor and any barista scheduled before 6:30 a.m.',
    responsibilities: [
      { role: 'Opening supervisor', duty: 'Disarms the alarm, runs the opening checklist and signs it off in the app before doors open.' },
      { role: 'Opening barista', duty: 'Dials in espresso, brews batch coffee and stocks the bar.' },
      { role: 'Store manager', duty: 'Reviews completed checklists daily and follows up on anything left unchecked.' },
    ],
    materials: [{ item: 'Alarm code and store keys' }, { item: 'Opening cash drawer ($200 float) from the safe' }, { item: 'Calibrated thermometer' },
      { item: 'Sanitizer test strips', since: 2 }, { item: 'Dial-in log' }],
    steps: [
      { text: 'Arrive by 5:45 a.m., disarm the alarm and turn on back-of-house lights. Never open alone before 5:45.' },
      { text: 'Walk the store: check for leaks, pests, signs of forced entry or equipment left on overnight.', note: 'Report anything unusual as an incident before continuing.' },
      { text: 'Turn on the espresso machine, grinders, batch brewer and hot water tower. Allow the espresso machine 30 minutes to reach temperature.' },
      { text: 'Record morning temperatures for every refrigerator and the freezer on the equipment log.', since: 2, note: 'Coolers 33–41°F, freezer 0°F or below. Out of range: move product and raise a maintenance request.' },
      { text: 'Check pastry delivery against the Oak Cliff Bakehouse ticket and receive it in the app.' },
      { text: 'Fill sanitizer buckets and test with strips (200–400 ppm quaternary).', since: 2 },
      { text: 'Dial in house and guest espresso: 18 g in, 36–40 g out, 27–32 seconds. Log the grind setting.' },
      { text: 'Brew the first batch of drip coffee and set the hold timer to 30 minutes.' },
      { text: 'Stock cups, lids, sleeves, milk and syrups at the bar to par.' },
      { text: 'Count the opening drawer with a second person and record the float in the POS.' },
      { text: 'Turn on the POS, menu screens, music and dining-room lights.' },
      { text: 'Unlock the front door at 6:30 a.m. and complete the opening checklist in the app.' },
    ],
    revisions: [
      { revision: 1, author: KWAME, approver: TENDAI, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue for opening day.' },
      { revision: 2, author: KWAME, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2026-02-09', changeSummary: 'Added morning temperature log and sanitizer test after the January health-code refresher.' },
    ],
  },
  {
    key: 'closing', title: 'Store closing', department: 'BAR', owner: KWAME, reviewIntervalMonths: 12,
    purpose: 'Close the cafe so it is clean, secure and ready for the opening crew, with the day’s cash reconciled.',
    scope: 'Every closing shift. The closing supervisor is accountable; all closing staff take part.',
    responsibilities: [
      { role: 'Closing supervisor', duty: 'Runs the closing checklist, counts the drawer with a witness, sets the alarm.' },
      { role: 'Closing barista', duty: 'Cleans the bar, backflushes the espresso machine and restocks.' },
      { role: 'Store manager', duty: 'Reviews closing checklists and cash variances the next morning.' },
    ],
    materials: [{ item: 'Cafiza espresso cleaner and blind basket' }, { item: 'Grinder cleaning tablets' }, { item: 'Deposit bag and drawer count sheet' },
      { item: 'Ice-machine sanitizer', since: 3 }],
    steps: [
      { text: 'At 7:30 p.m. stop brewing new batch coffee; brew to order until close.' },
      { text: 'Lock the front door at 8:00 p.m. and turn the sign off.' },
      { text: 'Backflush each espresso group with Cafiza, then with clean water. Soak portafilters and baskets.' },
      { text: 'Deep-clean espresso group heads and replace shower screens if worn.' },
      { text: 'Run grinder cleaning tablets through the house grinder and empty the hoppers.' },
      { text: 'Clean and sanitize the batch brewer, milk pitchers and steam wands.' },
      { text: 'Record evening temperatures on the equipment log.' },
      { text: 'Label, date and store leftover milk; discard anything past its use-by date and log it as expired.' },
      { text: 'Wipe down the bar, counters and dining tables; sweep and mop the floor, putting wet-floor signs out.' },
      { text: 'Empty and drain the ice bin; sanitize the scoop and bin walls.', since: 3 },
      { text: 'Run the dishwasher until clear and record the final rinse temperature.' },
      { text: 'Count the drawer with a witness, record the over/short in the POS and drop the deposit in the safe.' },
      { text: 'Take out trash and recycling; restock the bar for the morning.' },
      { text: 'Check every door, turn off lights and equipment, set the alarm and complete the closing checklist.' },
    ],
    revisions: [
      { revision: 1, author: KWAME, approver: TENDAI, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue for opening day.' },
      { revision: 2, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-06-29', changeSummary: 'Wet-floor signs required while mopping (after the June slip incident).' },
      { revision: 3, author: KWAME, status: 'IN_REVIEW', submittedOn: '2026-11-24', changeSummary: 'Adds nightly ice-bin drain and sanitize step after the ice machine compressor repair.' },
    ],
  },
  {
    key: 'cash', title: 'Cash handling and drawer reconciliation', department: 'MGMT', owner: WANJIRU, reviewIntervalMonths: 12,
    purpose: 'Protect cash, make variances visible the same day and keep staff safe from accusations by always counting in pairs.',
    scope: 'All cash drawers, the safe and bank deposits. Applies to anyone who opens, closes or handles a drawer.',
    responsibilities: [
      { role: 'Cashier', duty: 'Keeps the drawer in their name for the shift; never shares a drawer.' },
      { role: 'Supervisor', duty: 'Witnesses every count and signs the count sheet.', since: 3 },
      { role: 'Store manager', duty: 'Prepares the bank deposit and investigates any variance over $5.' },
      { role: 'Owner', duty: 'Reviews the weekly over/short report.' },
    ],
    materials: [{ item: 'Drawer count sheet' }, { item: 'Tamper-evident deposit bags' }, { item: 'Counterfeit detection pen' }],
    steps: [
      { text: 'Start each drawer with a $200 float counted and signed for by the cashier.' },
      { text: 'Count every drawer with a second person present (two-person rule).', since: 3 },
      { text: 'Check $50 and $100 bills with the counterfeit pen and under light.' },
      { text: 'Keep large bills under the drawer tray; skim to the safe when the drawer exceeds $400.' },
      { text: 'Never leave a drawer open or unattended; lock the register when stepping away.' },
      { text: 'At close, count the drawer back to $200, record the over/short in the POS and on the sheet.' },
      { text: 'Report any variance over $5 to the manager before leaving and record it as a cash-handling incident.', since: 3 },
      { text: 'Seal the deposit in a numbered bag, log the bag number and place it in the floor safe.' },
      { text: 'Manager deposits cash at the bank by 11 a.m. the next business day and attaches the slip.' },
    ],
    revisions: [
      { revision: 1, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue.' },
      { revision: 2, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-01-05', changeSummary: 'Aligned with the 2026 handbook: skim threshold lowered to $400.' },
      { revision: 3, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-08-24', changeSummary: 'Two-person count and variance reporting after the Aug 15 drawer shortage (INC-1004).' },
    ],
  },
  {
    key: 'cleaning', title: 'Cleaning and sanitation', department: 'OPS', owner: EMEKA, reviewIntervalMonths: 12,
    purpose: 'Keep food-contact surfaces clean and sanitized, prevent cross-contact with allergens and pass health inspections.',
    scope: 'Front bar, back of house, dish area, restrooms and dining room. Daily, weekly and monthly tasks.',
    responsibilities: [
      { role: 'All staff', duty: 'Clean as you go; sanitize food-contact surfaces every four hours.' },
      { role: 'Operations assistant', duty: 'Owns the weekly deep clean and keeps chemical stock and SDS binder current.' },
      { role: 'Store manager', duty: 'Spot-checks cleaning logs and chemical concentrations weekly.' },
    ],
    materials: [{ item: 'Quaternary sanitizer and test strips' }, { item: 'Color-coded cloths (red sanitize, blue glass, green dining)' },
      { item: 'Safety data sheet (SDS) binder' }, { item: 'Gloves and eye protection' }],
    steps: [
      { text: 'Wash, rinse, sanitize: clean surfaces with detergent before applying sanitizer; let it air dry.' },
      { text: 'Change sanitizer buckets every four hours or when visibly dirty; test each new bucket.' },
      { text: 'Use the dedicated allergen (oat/almond) pitchers and rinse steam wands between milks.' },
      { text: 'Clean restrooms every two hours during open hours and initial the door log.' },
      { text: 'Run the dish machine at 180°F final rinse or above; stop and report if it reads lower.' },
      { text: 'Weekly: degrease the hood filters, clean behind equipment, descale kettles and wipe walls.' },
      { text: 'Monthly: delime the dishwasher and clean the ice machine (see equipment maintenance SOP).' },
      { text: 'Store chemicals below and away from food and single-use items; never mix chemicals.' },
    ],
    revisions: [
      { revision: 1, author: EMEKA, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2025-11-01', changeSummary: 'First issue, consolidating the opening-day cleaning list.' },
    ],
    // Annual review is overdue: due Nov 1, 2026.
    nextReviewOn: '2026-11-01',
  },
  {
    key: 'receiving', title: 'Inventory receiving', department: 'OPS', owner: EMEKA, reviewIntervalMonths: 12,
    purpose: 'Accept only what was ordered, in good condition and at the right temperature, and record it so stock and payables stay accurate.',
    scope: 'All supplier deliveries: coffee, dairy, bakery, packaging, syrups and cleaning supplies.',
    responsibilities: [
      { role: 'Receiver (shift supervisor or operations assistant)', duty: 'Checks the delivery against the purchase order and records the receipt in the app.' },
      { role: 'Store manager', duty: 'Resolves shortages, damages and price differences with the supplier.' },
      { role: 'Bookkeeper', duty: 'Matches the invoice to the PO and receipt before payment (three-way match).', since: 2 },
    ],
    materials: [{ item: 'Probe thermometer' }, { item: 'Purchase order (in the app)' }, { item: 'Date labels' }],
    steps: [
      { text: 'Open the purchase order in the app before the driver unloads.', since: 2 },
      { text: 'Count cases and check each line against the PO; note shortages on the driver’s ticket.' },
      { text: 'Probe dairy: reject anything above 41°F. Frozen product must be solid with no thaw signs.' },
      { text: 'Inspect packaging for crushing, leaks or pests; refuse or photograph damaged cases.' },
      { text: 'Record the receipt in the app with quantities actually received; damaged units go on a damage write-off.', since: 2 },
      { text: 'Label with the received date and use-by date; rotate stock first-in, first-out.' },
      { text: 'Put refrigerated items away within 15 minutes of delivery.' },
      { text: 'File the delivery ticket; the bookkeeper matches it to the invoice.' },
    ],
    revisions: [
      { revision: 1, author: EMEKA, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue.' },
      { revision: 2, author: EMEKA, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-09-01', changeSummary: 'Receive against purchase orders in the app for the perpetual-inventory cutover; three-way match.' },
    ],
  },
  {
    key: 'shutdown', title: 'Equipment shutdown and power loss', department: 'OPS', owner: EMEKA, reviewIntervalMonths: 12,
    purpose: 'Shut equipment down safely for cleaning, service or a power outage, and protect cold product until power returns.',
    scope: 'Espresso machines, grinders, brewers, refrigeration, ice machine and dishwasher.',
    responsibilities: [
      { role: 'Shift supervisor', duty: 'Decides when to shut down and calls the manager.' },
      { role: 'Operations assistant', duty: 'Follows lockout steps before any cleaning or service.' },
    ],
    materials: [{ item: 'Lockout tags' }, { item: 'Probe thermometer' }, { item: 'Emergency contact list' }],
    steps: [
      { text: 'Switch the espresso machine off at the unit, then at its breaker; tag the breaker before opening panels.' },
      { text: 'Release boiler pressure by opening the steam wand over a drip tray once the machine has cooled.' },
      { text: 'During a power loss keep refrigerator doors closed; record the time power went out.' },
      { text: 'After 4 hours without power, probe cold product and discard anything above 41°F; log it as expired.' },
      { text: 'Restart refrigeration first, then the ice machine, then brewing equipment.' },
    ],
    revisions: [
      { revision: 1, author: EMEKA, status: 'DRAFT', changeSummary: 'First draft after the October storm outage drill.' },
    ],
  },
  {
    key: 'maintenance', title: 'Equipment maintenance', department: 'OPS', owner: WANJIRU, reviewIntervalMonths: 12,
    purpose: 'Keep equipment running and prevent breakdowns through scheduled maintenance, prompt repair requests and good records.',
    scope: 'All equipment on the fixed asset register, the water filtration system and building systems.',
    responsibilities: [
      { role: 'All staff', duty: 'Report faults immediately as a maintenance request in the app.' },
      { role: 'Operations assistant', duty: 'Performs in-house preventive tasks and tracks requests to closure.' },
      { role: 'Store manager', duty: 'Assigns vendors, approves repair invoices and closes requests once the fix is confirmed.' },
    ],
    materials: [{ item: 'Maintenance schedule (in the app)' }, { item: 'Water hardness test kit', since: 2 }, { item: 'Vendor contact list' }],
    steps: [
      { text: 'Log every fault as a maintenance request with the equipment, what happened and a priority.' },
      { text: 'HIGH priority (food safety or bar down): call the manager and the service vendor immediately.' },
      { text: 'Assign each request to an in-house technician or a service vendor and track it through to resolved.' },
      { text: 'Quarterly: espresso and grinder preventive maintenance by Metroplex Espresso Service.' },
      { text: 'Every six months: replace water filtration cartridges and test hardness.', since: 2, note: 'Scale build-up caused the January 2026 boiler failure.' },
      { text: 'Monthly: delime the dishwasher; quarterly: descale and sanitize the ice machine.' },
      { text: 'Record cost and how it was paid when resolving; vendor invoices go to Payables for approval.' },
      { text: 'Manager confirms the repair holds before closing the request.' },
    ],
    revisions: [
      { revision: 1, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue.' },
      { revision: 2, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-01-20', changeSummary: 'Added six-month filter change and hardness test after the Jan 13 boiler failure (INC-1001).' },
    ],
  },
  {
    key: 'safety', title: 'Workplace safety', department: 'MGMT', owner: TENDAI, reviewIntervalMonths: 12,
    purpose: 'Prevent injuries to staff and customers and make sure everyone knows what to do in an emergency.',
    scope: 'All employees, contractors and visitors in the cafe and on the patio.',
    responsibilities: [
      { role: 'Owner', duty: 'Maintains insurance, first-aid supplies and emergency equipment.' },
      { role: 'Shift supervisor', duty: 'Acts as safety lead on shift and reports every injury.' },
      { role: 'All staff', duty: 'Follow safe practices and report hazards straight away.' },
    ],
    materials: [{ item: 'First-aid kit with burn gel' }, { item: 'Fire extinguishers (Class K and ABC)' }, { item: 'Non-slip shoes' }, { item: 'Wet-floor signs' }],
    steps: [
      { text: 'Wear non-slip closed-toe shoes on every shift.' },
      { text: 'Purge steam wands away from the body and wrap with a cloth before wiping.', since: 2 },
      { text: 'Announce “hot behind” and “corner” when moving with hot liquids.' },
      { text: 'Place wet-floor signs before mopping and remove them only when the floor is dry.' },
      { text: 'Lift with your legs; get help for anything over 40 lb (milk crates, bean sacks).' },
      { text: 'For burns: cool under running water for 20 minutes, apply burn gel and report it.', since: 2 },
      { text: 'Know both exits and the extinguisher locations; in a fire, evacuate first and call 911.' },
      { text: 'Report every injury, however minor, as an incident before the end of the shift.' },
    ],
    revisions: [
      { revision: 1, author: TENDAI, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue.' },
      { revision: 2, author: TENDAI, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2026-04-06', changeSummary: 'Steam wand handling and burn first aid after the March steam burn (INC-1002).' },
    ],
  },
  {
    key: 'incidents', title: 'Incident reporting', department: 'MGMT', owner: TENDAI, reviewIntervalMonths: 12,
    purpose: 'Capture what happened while it is fresh, protect people and the business, and fix the cause so it does not happen again.',
    scope: 'Injuries, food-safety events, customer complaints, property damage, equipment failures, security and cash events.',
    responsibilities: [
      { role: 'Person who saw it', duty: 'Reports it in the app the same shift.' },
      { role: 'Shift supervisor', duty: 'Takes immediate action and collects witness names.' },
      { role: 'Store manager or owner', duty: 'Investigates, records the corrective action and closes the incident.' },
    ],
    materials: [{ item: 'Incident form (in the app)' }, { item: 'Phone camera for photos' }],
    steps: [
      { text: 'Make the area safe and give first aid; call 911 for anything serious.' },
      { text: 'Report the incident in the app: date and time, category, what happened, who was involved and witnesses.' },
      { text: 'Record the immediate action taken.' },
      { text: 'For injuries to customers or staff, notify the owner the same day; the owner decides on notifying the insurer.' },
      { text: 'The manager investigates the root cause within 3 days and records a corrective action.' },
      { text: 'If a follow-up is needed, assign it as a task with a due date.' },
      { text: 'Close the incident only after the corrective action is in place and any follow-up is done.' },
    ],
    revisions: [
      { revision: 1, author: TENDAI, approver: WANJIRU, status: 'APPROVED', effectiveOn: '2025-06-01', changeSummary: 'First issue.' },
    ],
    // Reviewed with no changes in June 2026.
    nextReviewOn: '2027-06-01',
  },
  {
    key: 'onboarding', title: 'Employee onboarding', department: 'MGMT', owner: WANJIRU, reviewIntervalMonths: 12,
    purpose: 'Bring new hires on legally and consistently so they are safe, paid correctly and productive within two weeks.',
    scope: 'Every new employee, from offer acceptance to the end of their first 30 days.',
    responsibilities: [
      { role: 'Store manager', duty: 'Runs the onboarding checklist and the first-week training plan.' },
      { role: 'Owner', duty: 'Signs the offer letter and verifies Form I-9 documents.' },
      { role: 'Trainer (shift supervisor)', duty: 'Delivers bar, cash and food-safety training.' },
    ],
    materials: [{ item: 'Offer letter and job description' }, { item: 'Form I-9 and Form W-4' }, { item: 'Employee handbook (v2)', since: 2 }, { item: 'Training checklist' }],
    steps: [
      { text: 'Send the offer letter and job description; record the signed copies in HR documents.' },
      { text: 'Complete Form I-9 section 1 on or before day one and section 2 within three business days.' },
      { text: 'Collect Form W-4 and direct-deposit details; report the new hire to the Texas Attorney General within 20 days.' },
      { text: 'Issue the employee handbook and record the signed acknowledgement.', since: 2 },
      { text: 'Schedule a food handler course to finish within 60 days of hire.' },
      { text: 'Train on opening, closing, cash handling and workplace safety SOPs; record each in the onboarding checklist.' },
      { text: 'Review progress at day 30 and set the first performance review date.' },
    ],
    revisions: [
      { revision: 1, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2025-05-01', changeSummary: 'First issue for the opening hires.' },
      { revision: 2, author: WANJIRU, approver: TENDAI, status: 'APPROVED', effectiveOn: '2026-01-05', changeSummary: 'Handbook v2 acknowledgement added.' },
    ],
  },
];
