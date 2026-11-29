/** Fictional operations content: checklists, incidents, tasks and daily-report notes. */
import type { IncidentCategory, IncidentPersonRole, IncidentSeverity, IncidentStatus, OpsTaskStatus, TaskPriority } from '@ember/shared';
import type { IsoDay } from './dates';

export interface ChecklistItemSeed { label: string; required?: boolean; inputType?: 'CHECK' | 'TEMPERATURE' | 'NUMBER' | 'TEXT'; min?: number; max?: number; unit?: string; asset?: string }
export interface ChecklistTemplateSeed { key: string; name: string; kind: 'OPENING' | 'CLOSING' | 'CLEANING' | 'EQUIPMENT_INSPECTION'; frequency: 'DAILY' | 'WEEKLY'; sop?: string; items: ChecklistItemSeed[] }

const cooler = (label: string, asset: string): ChecklistItemSeed => ({ label, inputType: 'TEMPERATURE', min: 33, max: 41, unit: '°F', asset });

export const CHECKLIST_TEMPLATES: ChecklistTemplateSeed[] = [
  {
    key: 'opening', name: 'Opening checklist', kind: 'OPENING', frequency: 'DAILY', sop: 'opening',
    items: [
      { label: 'Alarm disarmed, walk-through done (no leaks, pests or forced entry)' },
      { label: 'Espresso machine, grinders and brewers on' },
      { label: 'Pastry delivery checked against ticket and received' },
      { label: 'Sanitizer buckets filled and tested (200–400 ppm)' },
      { label: 'House espresso dialed in and logged' },
      { label: 'Guest espresso dialed in and logged' },
      { label: 'First batch brew made, hold timer set' },
      { label: 'Bar stocked to par (cups, lids, milk, syrups)' },
      { label: 'Opening drawer counted with a witness ($200 float)' },
      { label: 'POS, menu screens and music on' },
      { label: 'Restrooms checked and stocked' },
      { label: 'Front door unlocked at 6:30 a.m.' },
    ],
  },
  {
    key: 'closing', name: 'Closing checklist', kind: 'CLOSING', frequency: 'DAILY', sop: 'closing',
    items: [
      { label: 'Front door locked at 8:00 p.m., sign off' },
      { label: 'Espresso groups backflushed with Cafiza and rinsed' },
      { label: 'Espresso group heads deep-cleaned' },
      { label: 'Grinders cleaned, hoppers emptied' },
      { label: 'Batch brewer, pitchers and steam wands cleaned and sanitized' },
      { label: 'Leftover milk labeled; expired product discarded and logged' },
      { label: 'Bar, counters and tables wiped down' },
      { label: 'Floors swept and mopped with wet-floor signs out' },
      { label: 'Dishwasher run clear' },
      { label: 'Drawer counted with a witness; over/short recorded' },
      { label: 'Deposit sealed and placed in the safe' },
      { label: 'Trash and recycling out' },
      { label: 'Bar restocked for the morning' },
      { label: 'Doors checked, lights and equipment off, alarm set' },
    ],
  },
  {
    key: 'daily-clean', name: 'Daily cleaning log', kind: 'CLEANING', frequency: 'DAILY', sop: 'cleaning',
    items: [
      { label: 'Restrooms cleaned (morning)' },
      { label: 'Restrooms cleaned (midday)' },
      { label: 'Restrooms cleaned (afternoon)' },
      { label: 'Sanitizer buckets changed every 4 hours' },
      { label: 'Pastry case glass and shelves cleaned' },
      { label: 'Condiment bar wiped and restocked' },
      { label: 'Dish machine final rinse temperature', inputType: 'TEMPERATURE', min: 180, max: 200, unit: '°F', asset: 'DW-001' },
      { label: 'Sanitizer concentration (ppm)', inputType: 'NUMBER', min: 200, max: 400, unit: 'ppm' },
    ],
  },
  {
    key: 'weekly-deep', name: 'Weekly deep clean', kind: 'CLEANING', frequency: 'WEEKLY', sop: 'cleaning',
    items: [
      { label: 'Hood filters degreased' },
      { label: 'Behind and under equipment cleaned' },
      { label: 'Walls and baseboards wiped' },
      { label: 'Kettles and hot water tower descaled' },
      { label: 'Patio furniture washed' },
      { label: 'Dry storage shelves wiped, stock rotated FIFO' },
      { label: 'Chemical stock and SDS binder checked' },
      { label: 'Notes for the manager', required: false, inputType: 'TEXT' },
    ],
  },
  {
    key: 'temps', name: 'Equipment temperature log', kind: 'EQUIPMENT_INSPECTION', frequency: 'DAILY', sop: 'opening',
    items: [
      cooler('AM · Reach-in refrigerator (RF-001)', 'RF-001'),
      cooler('AM · Bar refrigerator 1 (RF-002)', 'RF-002'),
      cooler('AM · Bar refrigerator 2 (RF-003)', 'RF-003'),
      cooler('AM · Pastry display case (RF-006)', 'RF-006'),
      { label: 'AM · Reach-in freezer (RF-004)', inputType: 'TEMPERATURE', min: -10, max: 0, unit: '°F', asset: 'RF-004' },
      cooler('PM · Reach-in refrigerator (RF-001)', 'RF-001'),
      cooler('PM · Bar refrigerator 1 (RF-002)', 'RF-002'),
      cooler('PM · Bar refrigerator 2 (RF-003)', 'RF-003'),
      cooler('PM · Pastry display case (RF-006)', 'RF-006'),
      { label: 'PM · Reach-in freezer (RF-004)', inputType: 'TEMPERATURE', min: -10, max: 0, unit: '°F', asset: 'RF-004' },
      { label: 'Ice machine bin clean, no buildup (RF-005)', asset: 'RF-005' },
      { label: 'Water filter pressure gauge in the green (EQ-009)', asset: 'EQ-009' },
    ],
  },
];

// ── Incidents ───────────────────────────────────────────────────────────────

export interface IncidentSeed {
  occurredAt: string; // local "YYYY-MM-DDTHH:MM" (America/Chicago)
  category: IncidentCategory;
  severity: IncidentSeverity;
  title: string;
  location: string;
  description: string;
  immediateAction: string;
  rootCause?: string;
  correctiveAction?: string;
  followUp?: { text: string; due: IsoDay; assignee: string; done?: IsoDay; doneBy?: string };
  status: IncidentStatus;
  reportedBy: string;
  closedBy?: string;
  closedOn?: IsoDay;
  asset?: string;
  /** Title of a seeded maintenance task to link. */
  maintenance?: string;
  insuranceNotified?: boolean;
  people: Array<{ employee?: string; name?: string; role: IncidentPersonRole; injured?: boolean; notes?: string }>;
}

export const INCIDENT_SEEDS: IncidentSeed[] = [
  {
    occurredAt: '2026-01-13T06:50', category: 'EQUIPMENT', severity: 'HIGH', title: 'Espresso machine down during morning rush',
    location: 'Front bar', asset: 'EQ-001', maintenance: 'Emergency repair: boiler element and pump',
    description: 'EQ-001 tripped its breaker at 6:50 a.m. and would not heat. Boiler pressure stayed at zero. About 40 drinks were made on the backup 1-group machine; longer waits all morning.',
    immediateAction: 'Switched to the EQ-004 backup machine, posted a sign, called Metroplex Espresso Service (4-hour emergency response).',
    rootCause: 'Scale build-up on the heating element; the water filtration cartridges had not been changed since opening.',
    correctiveAction: 'Element and pump replaced same day. Added six-month filter change and hardness test to the equipment maintenance SOP (rev 2).',
    status: 'CLOSED', reportedBy: 'EO-1003', closedBy: 'EO-1001', closedOn: '2026-01-20',
    people: [{ employee: 'EO-1003', role: 'EMPLOYEE', notes: 'Opening supervisor' }, { employee: 'EO-1004', role: 'WITNESS' }],
  },
  {
    occurredAt: '2026-03-14T08:05', category: 'INJURY', severity: 'LOW', title: 'Steam wand burn to barista’s hand',
    location: 'Front bar', asset: 'EQ-001',
    description: 'While wiping the steam wand straight after purging, Amara burned the back of her right hand. Small first-degree burn, no blistering.',
    immediateAction: 'Cooled under running water for 20 minutes and applied burn gel from the first-aid kit. Amara finished the shift on register.',
    rootCause: 'Wand wiped bare-handed immediately after purging; no written guidance on steam wand handling.',
    correctiveAction: 'Retrained the team on purging away from the body and wrapping the wand; added to workplace safety SOP rev 2. Restocked burn gel.',
    followUp: { text: 'Restock first-aid kit burn gel and check expiry dates', due: '2026-03-21', assignee: 'EO-1007', done: '2026-03-18', doneBy: 'EO-1007' },
    status: 'CLOSED', reportedBy: 'EO-1003', closedBy: 'EO-1002', closedOn: '2026-04-06',
    people: [{ employee: 'EO-1005', role: 'EMPLOYEE', injured: true, notes: 'First-degree burn, first aid only; no medical treatment' }, { employee: 'EO-1003', role: 'WITNESS' }],
  },
  {
    occurredAt: '2026-06-21T15:40', category: 'CUSTOMER', severity: 'MEDIUM', title: 'Customer slipped on wet floor near restrooms',
    location: 'Dining room, restroom corridor', insuranceNotified: true,
    description: 'A customer slipped on a freshly mopped section of the corridor and fell onto one knee. They declined an ambulance and left after 20 minutes. No wet-floor sign was out.',
    immediateAction: 'Helped the customer up, offered ice and a seat, took contact details and two witness names. Photographed the area.',
    rootCause: 'Mid-afternoon mop without a wet-floor sign; signs were stored in the back.',
    correctiveAction: 'Wet-floor signs moved next to the mop sink and made mandatory in the closing SOP (rev 2). Mid-day mopping moved to after the lunch rush. Redbud Mutual notified; no claim filed by the customer.',
    status: 'CLOSED', reportedBy: 'EO-1006', closedBy: 'EO-1001', closedOn: '2026-07-10',
    people: [{ name: 'Customer (details on file)', role: 'CUSTOMER', injured: true, notes: 'Bruised knee; declined medical attention' }, { employee: 'EO-1006', role: 'EMPLOYEE' }, { name: 'Regular customer (witness)', role: 'WITNESS' }],
  },
  {
    occurredAt: '2026-08-15T20:10', category: 'CASH_HANDLING', severity: 'LOW', title: 'Closing drawer $40 short',
    location: 'Front counter',
    description: 'The closing count came to $160 against a $200 float plus cash sales. Recount confirmed a $40 shortage. Two cashiers had shared the drawer during the evening rush.',
    immediateAction: 'Recounted with the closing supervisor, recorded the variance in the POS, informed the manager by text.',
    rootCause: 'Shared drawer and no second-person count; likely a change error on a $50 bill.',
    correctiveAction: 'Cash handling SOP rev 3: one cashier per drawer, two-person counts and variance reporting over $5.',
    status: 'CLOSED', reportedBy: 'EO-1003', closedBy: 'EO-1002', closedOn: '2026-08-24',
    people: [{ employee: 'EO-1003', role: 'EMPLOYEE' }, { employee: 'EO-1008', role: 'EMPLOYEE' }],
  },
  {
    occurredAt: '2026-10-07T09:15', category: 'PROPERTY_DAMAGE', severity: 'LOW', title: 'Crushed case of lids on GreenCup delivery',
    location: 'Back door / dry storage',
    description: 'A case of 1,000 sip lids was crushed on the delivery dolly; the sleeves split and the lids were bent and unusable.',
    immediateAction: 'Photographed the case, noted it on the driver’s ticket and set it aside.',
    rootCause: 'Case loaded under heavier cases on the truck.',
    correctiveAction: 'Case written off as a damage adjustment in inventory (1,000 lids); receiving SOP already requires inspecting cases before signing.',
    status: 'CLOSED', reportedBy: 'EO-1007', closedBy: 'EO-1002', closedOn: '2026-10-09',
    people: [{ employee: 'EO-1007', role: 'EMPLOYEE', notes: 'Receiver' }, { name: 'GreenCup delivery driver', role: 'VENDOR' }],
  },
  {
    occurredAt: '2026-11-06T14:30', category: 'FOOD_SAFETY', severity: 'HIGH', title: 'Bar refrigerator holding dairy above 41°F',
    location: 'Front bar', asset: 'RF-003', maintenance: 'Replace worn door gasket on bar refrigerator',
    description: 'PM temperature log showed RF-003 at 43°F. Half & half and whole milk had been in the unit since the morning delivery. Door gasket visibly torn at the hinge side.',
    immediateAction: 'Moved all dairy to RF-001, discarded two opened quarts of half & half held above 41°F for over 4 hours, raised a HIGH maintenance request.',
    rootCause: 'Worn door gasket letting warm air in during busy afternoons.',
    correctiveAction: 'Dairy kept in RF-001 and RF-002 only until the gasket is replaced; PM readings on RF-003 checked hourly.',
    followUp: { text: 'Verify RF-003 holds 41°F or below for 3 days after the gasket is replaced', due: '2026-12-04', assignee: 'EO-1003' },
    status: 'ACTION_REQUIRED', reportedBy: 'EO-1003',
    people: [{ employee: 'EO-1003', role: 'EMPLOYEE' }],
  },
  {
    occurredAt: '2026-11-21T10:45', category: 'CUSTOMER', severity: 'MEDIUM', title: 'Customer reports possible dairy in oat milk latte',
    location: 'Front bar',
    description: 'A customer with a dairy allergy said their oat latte tasted of dairy and they felt an itchy throat. They took an antihistamine and did not need further treatment.',
    immediateAction: 'Apologized, refunded the drink, recorded the customer’s contact details, checked which pitcher and wand were used.',
    rootCause: 'Under investigation: possible shared pitcher during the Saturday rush.',
    status: 'INVESTIGATING', reportedBy: 'EO-1004',
    people: [{ name: 'Customer (details on file)', role: 'CUSTOMER', injured: true, notes: 'Mild reaction, self-treated' }, { employee: 'EO-1004', role: 'EMPLOYEE' }, { employee: 'EO-1006', role: 'WITNESS' }],
  },
];

// ── Operational tasks ───────────────────────────────────────────────────────

export interface TaskSeed {
  title: string;
  description?: string;
  assignee?: string;
  createdBy: string;
  createdOn: IsoDay;
  due: IsoDay;
  priority: TaskPriority;
  status: OpsTaskStatus;
  startedOn?: IsoDay;
  completedOn?: IsoDay;
  completedBy?: string;
  note?: string;
}

export const TASK_SEEDS: TaskSeed[] = [
  { title: 'Quarterly fire extinguisher visual check', assignee: 'EO-1007', createdBy: 'EO-1002', createdOn: '2026-09-25', due: '2026-10-01', priority: 'MEDIUM', status: 'DONE', completedOn: '2026-09-30', completedBy: 'EO-1007', note: 'All gauges green, tags initialed.' },
  { title: 'Deep-clean and reseal patio tables', assignee: 'EO-1007', createdBy: 'EO-1002', createdOn: '2026-10-12', due: '2026-10-20', priority: 'LOW', status: 'DONE', completedOn: '2026-10-19', completedBy: 'EO-1007' },
  { title: 'Order replacement door gasket for RF-003', description: 'Lone Star Restaurant Supply part #G-2271. Confirm ETA.', assignee: 'EO-1007', createdBy: 'EO-1002', createdOn: '2026-11-07', due: '2026-11-10', priority: 'HIGH', status: 'DONE', completedOn: '2026-11-20', completedBy: 'EO-1007', note: 'Back-ordered; ETA Dec 2.' },
  { title: 'Restock retail shelf with holiday blend bags', assignee: 'EO-1005', createdBy: 'EO-1002', createdOn: '2026-11-18', due: '2026-11-21', priority: 'MEDIUM', status: 'DONE', completedOn: '2026-11-21', completedBy: 'EO-1005' },
  { title: 'Update allergen signage at the bar', description: 'Add oat/almond pitcher color code and “please tell us about allergies” card after the Nov 21 complaint.', assignee: 'EO-1002', createdBy: 'EO-1001', createdOn: '2026-11-22', due: '2026-11-25', priority: 'HIGH', status: 'IN_PROGRESS', startedOn: '2026-11-24' },
  { title: 'Schedule hood and exhaust cleaning', description: 'Semiannual cleaning; get two quotes.', assignee: 'EO-1001', createdBy: 'EO-1002', createdOn: '2026-11-02', due: '2026-11-20', priority: 'MEDIUM', status: 'OPEN' },
  { title: 'Recount espresso beans after count discrepancy', description: 'Nov 22 count was 5 lb short of the system; recount dry storage and the bar.', assignee: 'EO-1003', createdBy: 'EO-1002', createdOn: '2026-11-23', due: '2026-11-28', priority: 'MEDIUM', status: 'OPEN' },
  { title: 'Holiday menu board and pricing', assignee: 'EO-1008', createdBy: 'EO-1002', createdOn: '2026-11-20', due: '2026-11-30', priority: 'MEDIUM', status: 'IN_PROGRESS', startedOn: '2026-11-26' },
  { title: 'Train Kofi Asante on cash handling and opening SOPs', assignee: 'EO-1002', createdBy: 'EO-1001', createdOn: '2026-11-25', due: '2026-12-09', priority: 'MEDIUM', status: 'OPEN' },
  { title: 'Post holiday hours on the door and website', assignee: 'EO-1002', createdBy: 'EO-1001', createdOn: '2026-11-25', due: '2026-12-15', priority: 'LOW', status: 'OPEN' },
  { title: 'Annual review of cleaning & sanitation SOP', description: 'Review is overdue; confirm chemical list and the new allergen pitcher rule.', assignee: 'EO-1007', createdBy: 'EO-1002', createdOn: '2026-11-02', due: '2026-11-15', priority: 'LOW', status: 'OPEN' },
];

export const DAILY_NOTES: Record<IsoDay, { manager: string; notes: string; issues?: string }> = {
  '2026-11-09': { manager: 'EO-1002', notes: 'Steady Monday. New holiday cups arrived partially.', issues: 'Cups back-ordered; using 12 oz for small drinks.' },
  '2026-11-10': { manager: 'EO-1002', notes: 'Catering order for Bishop Arts Dental went out on time.' },
  '2026-11-13': { manager: 'EO-1001', notes: 'Friday rush handled with three on bar. Pastry sold out by 1 p.m.' },
  '2026-11-14': { manager: 'EO-1001', notes: 'Busy Saturday; patio full until 2.', issues: 'RF-003 running warm again in the afternoon; dairy kept in RF-001.' },
  '2026-11-16': { manager: 'EO-1002', notes: 'Quiet Monday; deep clean done.' },
  '2026-11-20': { manager: 'EO-1002', notes: 'Gasket for RF-003 back-ordered until Dec 2.', issues: 'RF-003 above 41°F on both readings.' },
  '2026-11-21': { manager: 'EO-1001', notes: 'Allergen complaint from a customer at 10:45 (INC-1007). Refunded; investigating pitchers.', issues: 'Order more color-coded pitchers.' },
  '2026-11-22': { manager: 'EO-1001', notes: 'Sunday count: espresso 5 lb short; recount task created.' },
  '2026-11-23': { manager: 'EO-1002', notes: 'Closing checklist not completed; Kwame left early sick and the closer missed the group-head clean.', issues: 'Checklist missed; follow up with closing team.' },
  '2026-11-24': { manager: 'EO-1002', notes: 'Closing SOP rev 3 submitted for review.' },
  '2026-11-25': { manager: 'EO-1002', notes: 'Pre-Thanksgiving rush; cleaning log not finished.', issues: 'Daily cleaning log missed.' },
  '2026-11-26': { manager: 'EO-1001', notes: 'Closed for Thanksgiving.' },
};
