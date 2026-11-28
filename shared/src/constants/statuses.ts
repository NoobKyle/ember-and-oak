/**
 * Single source of truth for enumerated string values stored in the database.
 * SQLite has no native enum type, so Prisma stores these as strings and the
 * Zod schemas below enforce the allowed values at the API boundary.
 */

export const RECORD_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const USER_ROLES = ['OWNER', 'MANAGER', 'STAFF', 'ACCOUNTANT'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'INVITED', 'DISABLED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const EMPLOYEE_STATUSES = ['ACTIVE', 'ON_LEAVE', 'TERMINATED'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'SEASONAL'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const PAY_TYPES = ['HOURLY', 'SALARY'] as const;
export type PayType = (typeof PAY_TYPES)[number];

export const VENDOR_CATEGORIES = [
  'COFFEE_ROASTER',
  'DAIRY',
  'BAKERY',
  'PRODUCE',
  'PACKAGING',
  'EQUIPMENT',
  'UTILITIES',
  'SERVICES',
  'OTHER',
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

export const PAYMENT_TERMS = ['DUE_ON_RECEIPT', 'NET_15', 'NET_30', 'NET_45', 'COD', 'AUTOPAY'] as const;
export type PaymentTerms = (typeof PAYMENT_TERMS)[number];

export const DOCUMENT_CATEGORIES = [
  'CONTRACT',
  'INVOICE',
  'LICENSE',
  'PERMIT',
  'INSURANCE',
  'POLICY',
  'HR',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const NOTIFICATION_TYPES = ['INFO', 'WARNING', 'ALERT', 'TASK'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const AUDIT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'EXPORT', 'SYSTEM'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
