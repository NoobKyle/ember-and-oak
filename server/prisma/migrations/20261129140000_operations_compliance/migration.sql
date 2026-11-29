-- AlterTable
ALTER TABLE "MaintenanceTask" ADD COLUMN "assignedEmployeeId" TEXT;
ALTER TABLE "MaintenanceTask" ADD COLUMN "closedById" TEXT;
ALTER TABLE "MaintenanceTask" ADD COLUMN "closedOn" DATETIME;
ALTER TABLE "MaintenanceTask" ADD COLUMN "requestNumber" TEXT;
ALTER TABLE "MaintenanceTask" ADD COLUMN "resolvedOn" DATETIME;
ALTER TABLE "MaintenanceTask" ADD COLUMN "statusNote" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN "key" TEXT;

-- CreateTable
CREATE TABLE "Sop" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "docNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "departmentId" TEXT,
    "ownerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currentRevisionId" TEXT,
    "reviewIntervalMonths" INTEGER NOT NULL DEFAULT 12,
    "nextReviewOn" DATETIME,
    "archivedOn" DATETIME,
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Sop_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Sop_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SopRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sopId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "responsibilities" TEXT NOT NULL,
    "materials" TEXT NOT NULL,
    "steps" TEXT NOT NULL,
    "changeSummary" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "authorId" TEXT NOT NULL,
    "submittedOn" DATETIME,
    "reviewedById" TEXT,
    "reviewNote" TEXT,
    "approvedById" TEXT,
    "approvedOn" DATETIME,
    "effectiveOn" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SopRevision_sopId_fkey" FOREIGN KEY ("sopId") REFERENCES "Sop" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'DAILY',
    "sopId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ChecklistTemplate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChecklistTemplate_sopId_fkey" FOREIGN KEY ("sopId") REFERENCES "Sop" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistTemplateItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templateId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "inputType" TEXT NOT NULL DEFAULT 'CHECK',
    "minValue" REAL,
    "maxValue" REAL,
    "unit" TEXT,
    "assetId" TEXT,
    CONSTRAINT "ChecklistTemplateItem_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ChecklistTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChecklistTemplateItem_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "assignedToId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "completedById" TEXT,
    "completedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChecklistRun_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChecklistRun_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ChecklistTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistRunItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "value" REAL,
    "note" TEXT,
    "outOfRange" BOOLEAN NOT NULL DEFAULT false,
    "completedById" TEXT,
    "completedAt" DATETIME,
    "maintenanceTaskId" TEXT,
    CONSTRAINT "ChecklistRunItem_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ChecklistRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChecklistRunItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChecklistTemplateItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpsTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignedToId" TEXT,
    "createdById" TEXT,
    "dueDate" DATETIME NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "startedAt" DATETIME,
    "completedById" TEXT,
    "completedAt" DATETIME,
    "completionNote" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "OpsTask_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "managerId" TEXT NOT NULL,
    "notes" TEXT,
    "issues" TEXT,
    "submittedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DailyReport_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL,
    "reportedOn" DATETIME NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "description" TEXT NOT NULL,
    "immediateAction" TEXT,
    "rootCause" TEXT,
    "correctiveAction" TEXT,
    "followUpRequired" TEXT,
    "followUpDue" DATETIME,
    "followUpTaskId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reportedById" TEXT NOT NULL,
    "closedById" TEXT,
    "closedOn" DATETIME,
    "assetId" TEXT,
    "maintenanceTaskId" TEXT,
    "insuranceNotified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Incident_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Incident_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IncidentPerson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "incidentId" TEXT NOT NULL,
    "employeeId" TEXT,
    "name" TEXT,
    "role" TEXT NOT NULL,
    "injured" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    CONSTRAINT "IncidentPerson_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LegalRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "holder" TEXT,
    "employeeId" TEXT,
    "issuedOn" DATETIME,
    "effectiveOn" DATETIME,
    "expiresOn" DATETIME,
    "renewalCadence" TEXT,
    "renewalLeadDays" INTEGER NOT NULL DEFAULT 60,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "details" TEXT NOT NULL DEFAULT '[]',
    "summary" TEXT,
    "documentId" TEXT,
    "renewedFromId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LegalRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LegalRecord_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RegulatoryInspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "authority" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "inspector" TEXT,
    "score" INTEGER,
    "result" TEXT NOT NULL,
    "violations" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "followUpDue" DATETIME,
    "nextExpected" DATETIME,
    "documentId" TEXT,
    "legalRecordId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegulatoryInspection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RegulatoryInspection_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RegulatoryInspection_legalRecordId_fkey" FOREIGN KEY ("legalRecordId") REFERENCES "LegalRecord" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InsurancePolicy" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "carrierVendorId" TEXT,
    "contractId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "effectiveOn" DATETIME NOT NULL,
    "expiresOn" DATETIME NOT NULL,
    "premiumCents" INTEGER NOT NULL,
    "deductibleCents" INTEGER NOT NULL DEFAULT 0,
    "coverages" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "renewedFromId" TEXT,
    "notes" TEXT,
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InsurancePolicy_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InsurancePolicy_carrierVendorId_fkey" FOREIGN KEY ("carrierVendorId") REFERENCES "Vendor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InsurancePolicy_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "VendorContract" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InsurancePolicy_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ComplianceItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" DATETIME NOT NULL,
    "completedOn" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "recurrence" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'FILING',
    "rule" TEXT,
    "completedById" TEXT,
    "confirmationRef" TEXT,
    "notes" TEXT,
    "nextItemId" TEXT,
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ComplianceItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ComplianceItem_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ComplianceItem" ("authority", "category", "companyId", "completedOn", "createdAt", "description", "documentId", "dueDate", "id", "recurrence", "status", "title", "updatedAt") SELECT "authority", "category", "companyId", "completedOn", "createdAt", "description", "documentId", "dueDate", "id", "recurrence", "status", "title", "updatedAt" FROM "ComplianceItem";
DROP TABLE "ComplianceItem";
ALTER TABLE "new_ComplianceItem" RENAME TO "ComplianceItem";
CREATE INDEX "ComplianceItem_companyId_status_idx" ON "ComplianceItem"("companyId", "status");
CREATE INDEX "ComplianceItem_dueDate_idx" ON "ComplianceItem"("dueDate");
CREATE TABLE "new_VendorContract" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "contractNumber" TEXT,
    "vendorId" TEXT,
    "counterparty" TEXT,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "parties" TEXT,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME,
    "renewalDate" DATETIME,
    "noticeDays" INTEGER,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "annualValueCents" INTEGER,
    "totalValueCents" INTEGER,
    "paymentTerms" TEXT,
    "terms" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VendorContract_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendorContract_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendorContract_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VendorContract" ("annualValueCents", "autoRenew", "companyId", "createdAt", "documentId", "endDate", "id", "startDate", "status", "terms", "title", "type", "updatedAt", "vendorId") SELECT "annualValueCents", "autoRenew", "companyId", "createdAt", "documentId", "endDate", "id", "startDate", "status", "terms", "title", "type", "updatedAt", "vendorId" FROM "VendorContract";
DROP TABLE "VendorContract";
ALTER TABLE "new_VendorContract" RENAME TO "VendorContract";
CREATE INDEX "VendorContract_vendorId_idx" ON "VendorContract"("vendorId");
CREATE INDEX "VendorContract_endDate_idx" ON "VendorContract"("endDate");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Sop_companyId_status_idx" ON "Sop"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Sop_companyId_docNumber_key" ON "Sop"("companyId", "docNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SopRevision_sopId_revision_key" ON "SopRevision"("sopId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistTemplate_companyId_key_key" ON "ChecklistTemplate"("companyId", "key");

-- CreateIndex
CREATE INDEX "ChecklistTemplateItem_templateId_idx" ON "ChecklistTemplateItem"("templateId");

-- CreateIndex
CREATE INDEX "ChecklistRun_companyId_date_idx" ON "ChecklistRun"("companyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistRun_templateId_date_key" ON "ChecklistRun"("templateId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistRunItem_runId_itemId_key" ON "ChecklistRunItem"("runId", "itemId");

-- CreateIndex
CREATE INDEX "OpsTask_companyId_status_idx" ON "OpsTask"("companyId", "status");

-- CreateIndex
CREATE INDEX "OpsTask_assignedToId_idx" ON "OpsTask"("assignedToId");

-- CreateIndex
CREATE UNIQUE INDEX "OpsTask_companyId_number_key" ON "OpsTask"("companyId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReport_companyId_date_key" ON "DailyReport"("companyId", "date");

-- CreateIndex
CREATE INDEX "Incident_companyId_status_idx" ON "Incident"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_companyId_number_key" ON "Incident"("companyId", "number");

-- CreateIndex
CREATE INDEX "IncidentPerson_incidentId_idx" ON "IncidentPerson"("incidentId");

-- CreateIndex
CREATE INDEX "IncidentPerson_employeeId_idx" ON "IncidentPerson"("employeeId");

-- CreateIndex
CREATE INDEX "LegalRecord_companyId_kind_idx" ON "LegalRecord"("companyId", "kind");

-- CreateIndex
CREATE INDEX "LegalRecord_expiresOn_idx" ON "LegalRecord"("expiresOn");

-- CreateIndex
CREATE UNIQUE INDEX "RegulatoryInspection_companyId_number_key" ON "RegulatoryInspection"("companyId", "number");

-- CreateIndex
CREATE INDEX "InsurancePolicy_companyId_status_idx" ON "InsurancePolicy"("companyId", "status");

-- CreateIndex
CREATE INDEX "InsurancePolicy_expiresOn_idx" ON "InsurancePolicy"("expiresOn");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_key_key" ON "Notification"("userId", "key");


-- Backfill: maintenance workflow statuses and request numbers
UPDATE "MaintenanceTask" SET "status" = CASE WHEN "vendorId" IS NOT NULL THEN 'ASSIGNED' ELSE 'OPEN' END WHERE "status" = 'SCHEDULED';
UPDATE "MaintenanceTask" SET "status" = 'CLOSED', "resolvedOn" = "completedOn", "closedOn" = "completedOn" WHERE "status" = 'COMPLETED';
UPDATE "MaintenanceTask" SET "requestNumber" = 'MR-' || (1000 + (SELECT COUNT(*) FROM "MaintenanceTask" m2 WHERE m2."companyId" = "MaintenanceTask"."companyId" AND (m2."createdAt" < "MaintenanceTask"."createdAt" OR (m2."createdAt" = "MaintenanceTask"."createdAt" AND m2."id" <= "MaintenanceTask"."id"))));
-- Backfill: contract numbers and categories
UPDATE "VendorContract" SET "contractNumber" = 'CT-' || printf('%03d', (SELECT COUNT(*) FROM "VendorContract" c2 WHERE c2."companyId" = "VendorContract"."companyId" AND (c2."startDate" < "VendorContract"."startDate" OR (c2."startDate" = "VendorContract"."startDate" AND c2."id" <= "VendorContract"."id"))));
UPDATE "ComplianceItem" SET "kind" = CASE WHEN "category" IN ('PERMIT', 'INSURANCE', 'LICENSE') THEN 'RENEWAL' ELSE 'FILING' END;
