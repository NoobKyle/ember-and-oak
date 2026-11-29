/** API shapes for Legal & Compliance (see server/src/services/legal and compliance). */

export type Stage = 'NONE' | 'UPCOMING' | 'DUE_SOON' | 'DUE_TODAY' | 'OVERDUE' | 'DONE';
export type CalendarSource = 'FILING' | 'LEGAL_RECORD' | 'INSURANCE' | 'CONTRACT' | 'INSPECTION' | 'MAINTENANCE' | 'SOP_REVIEW';
type Ref = { id: string; title: string };

export interface CalendarEntry {
  id: string;
  source: CalendarSource;
  sourceId: string;
  kind: string;
  category: string;
  title: string;
  authority: string | null;
  dueDate: string;
  daysUntil: number;
  stage: Stage;
  done: boolean;
  completedOn: string | null;
  link: string;
}

export interface LegalOverview {
  entity: { legalName: string; entityType: string; ownership: string; formationState: string | null; formedOn: string | null; ein: string | null };
  records: { total: number; byKind: Record<string, number>; expiringSoon: Array<{ id: string; title: string; expiresOn: string | null; daysToExpiry: number | null }> };
  calendar: { next90: number; dueSoon: number; overdue: number; upcoming: CalendarEntry[] };
  insurance: { policies: number; annualPremiumCents: number; nextExpiry: string | null; pendingRenewal: number };
  contracts: { active: number; expiring: Array<{ id: string; title: string; noticeBy: string | null; renewsOn: string | null }>; annualValueCents: number };
  inspections: { latestHealth: Inspection | null; openViolations: number };
}

export interface LegalRecord {
  id: string;
  kind: string;
  type: string;
  title: string;
  issuer: string;
  referenceNumber: string | null;
  holder: string | null;
  employee: { id: string; name: string } | null;
  issuedOn: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  daysToExpiry: number | null;
  renewalCadence: string | null;
  renewalLeadDays: number;
  status: string;
  expiringSoon: boolean;
  details: Array<{ label: string; value: string }>;
  summary: string | null;
  document: Ref | null;
  renewedFromId: string | null;
}
export interface LegalRecordDetail extends LegalRecord {
  inspections: Array<{ id: string; number: string; date: string; type: string; result: string; score: number | null }>;
  previousTerms: Array<{ id: string; issuedOn: string | null; expiresOn: string | null; referenceNumber: string | null; status: string }>;
  renewedBy: Ref | null;
}

export interface Violation { code: string; description: string; severity: 'MINOR' | 'MAJOR' | 'CRITICAL'; corrected: boolean; correctedOn?: string | null }
export interface Inspection {
  id: string;
  number: string;
  date: string;
  authority: string;
  type: string;
  inspector: string | null;
  score: number | null;
  result: 'PASS' | 'PASS_WITH_VIOLATIONS' | 'FAIL';
  violations: Violation[];
  openViolations: number;
  notes: string | null;
  followUpDue: string | null;
  nextExpected: string | null;
  document: Ref | null;
  permit: Ref | null;
}

export interface Contract {
  id: string;
  contractNumber: string | null;
  title: string;
  type: string;
  vendor: { id: string; name: string } | null;
  counterparty: string | null;
  parties: string;
  effectiveOn: string;
  endDate: string | null;
  renewalDate: string | null;
  noticeDays: number | null;
  autoRenew: boolean;
  annualValueCents: number | null;
  totalValueCents: number | null;
  paymentTerms: string | null;
  terms: string | null;
  notes: string | null;
  storedStatus: string;
  status: string;
  renewsOn: string | null;
  noticeBy: string | null;
  daysToEnd: number | null;
  noticePassed: boolean;
  document: Ref | null;
}
export interface ContractDetail extends Contract {
  policies: Array<{ id: string; policyNumber: string; title: string; status: string }>;
  spend: { yearToDateCents: number; paidCents: number; bills: number; recent: Array<{ id: string; billNumber: string; issueDate: string; amountCents: number; status: string }> };
  history: Array<{ at: string; summary: string }>;
}

export interface Policy {
  id: string;
  policyNumber: string;
  type: string;
  title: string;
  carrier: { id: string; name: string } | null;
  contract: { id: string; contractNumber: string | null; title: string } | null;
  effectiveOn: string;
  expiresOn: string;
  daysToExpiry: number;
  premiumCents: number;
  deductibleCents: number;
  coverages: Array<{ label: string; limitCents: number; note?: string | null }>;
  status: string;
  notes: string | null;
  document: Ref | null;
  renewedFromId: string | null;
}
export interface PolicyDetail extends Policy {
  premiums: { billedThisTermCents: number; paidThisTermCents: number; bills: Array<{ id: string; billNumber: string; issueDate: string; description: string; amountCents: number; status: string }> };
  otherTerms: Array<{ id: string; policyNumber: string; effectiveOn: string; expiresOn: string; premiumCents: number; status: string }>;
}

export interface Filing {
  id: string;
  title: string;
  category: string;
  kind: string;
  authority: string;
  description: string | null;
  dueDate: string;
  daysUntil: number;
  stage: Stage;
  status: string;
  recurrence: string | null;
  rule: string | null;
  completedOn: string | null;
  completedBy: { id: string; name: string } | null;
  confirmationRef: string | null;
  notes: string | null;
  document: Ref | null;
  next: { id: string; title: string; dueDate: string; status: string } | null;
  previous: { id: string; title: string; dueDate: string; completedOn: string | null; confirmationRef: string | null } | null;
}

export interface DocumentSummary {
  id: string;
  title: string;
  category: string;
  documentType: string | null;
  fileName: string;
  sizeBytes: number;
  issuedAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  status: string;
  vendor: { id: string; name: string } | null;
  employee: { id: string; name: string } | null;
  links: number;
  hasBody: boolean;
}
export interface DocumentDetail {
  id: string;
  title: string;
  category: string;
  documentType: string | null;
  description: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  issuedAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  status: string;
  body: string | null;
  links: Array<{ label: string; href: string }>;
}
