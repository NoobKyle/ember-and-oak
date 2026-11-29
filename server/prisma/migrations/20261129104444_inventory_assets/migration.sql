-- CreateTable
CREATE TABLE "StorageLocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StorageLocation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "vendorId" TEXT,
    "purchaseItemId" TEXT,
    "packSize" INTEGER NOT NULL DEFAULT 1,
    "reorderPoint" INTEGER NOT NULL,
    "parLevel" INTEGER NOT NULL,
    "defaultLocationId" TEXT NOT NULL,
    "shelfLifeDays" INTEGER,
    "valuation" TEXT NOT NULL DEFAULT 'ASSET',
    "cogsAccountId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InventoryItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InventoryItem_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InventoryItem_purchaseItemId_fkey" FOREIGN KEY ("purchaseItemId") REFERENCES "PurchaseItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InventoryItem_defaultLocationId_fkey" FOREIGN KEY ("defaultLocationId") REFERENCES "StorageLocation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "memo" TEXT NOT NULL,
    "createdByName" TEXT,
    "journalEntryId" TEXT,
    "goodsReceiptId" TEXT,
    "billId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryTransaction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "transactionId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "qtyDelta" INTEGER NOT NULL,
    "valueDeltaCents" INTEGER NOT NULL,
    "unitCostCents" REAL NOT NULL DEFAULT 0,
    "expiresOn" DATETIME,
    "expectedQty" INTEGER,
    "countedQty" INTEGER,
    "reason" TEXT,
    "reviewedAt" DATETIME,
    "reviewedNote" TEXT,
    "goodsReceiptLineId" TEXT,
    "billLineId" TEXT,
    "seq" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "InventoryMovement_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "InventoryTransaction" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InventoryMovement_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InventoryMovement_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "StorageLocation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssetDepreciation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assetId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    CONSTRAINT "AssetDepreciation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Asset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "assetTag" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "make" TEXT,
    "model" TEXT,
    "serialNumber" TEXT,
    "location" TEXT,
    "purchaseDate" DATETIME NOT NULL,
    "inServiceDate" DATETIME NOT NULL,
    "costCents" INTEGER NOT NULL,
    "salvageCents" INTEGER NOT NULL DEFAULT 0,
    "usefulLifeMonths" INTEGER NOT NULL,
    "condition" TEXT NOT NULL DEFAULT 'GOOD',
    "status" TEXT NOT NULL DEFAULT 'IN_SERVICE',
    "warrantyExpiresOn" DATETIME,
    "notes" TEXT,
    "vendorId" TEXT,
    "loanId" TEXT,
    "depreciationMethod" TEXT NOT NULL DEFAULT 'STRAIGHT_LINE',
    "depreciationStart" DATETIME,
    "accountId" TEXT,
    "billId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Asset_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Asset_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Asset_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Asset" ("assetTag", "category", "companyId", "condition", "costCents", "createdAt", "id", "inServiceDate", "loanId", "location", "make", "model", "name", "notes", "purchaseDate", "salvageCents", "serialNumber", "status", "updatedAt", "usefulLifeMonths", "vendorId", "warrantyExpiresOn") SELECT "assetTag", "category", "companyId", "condition", "costCents", "createdAt", "id", "inServiceDate", "loanId", "location", "make", "model", "name", "notes", "purchaseDate", "salvageCents", "serialNumber", "status", "updatedAt", "usefulLifeMonths", "vendorId", "warrantyExpiresOn" FROM "Asset";
DROP TABLE "Asset";
ALTER TABLE "new_Asset" RENAME TO "Asset";
CREATE INDEX "Asset_companyId_idx" ON "Asset"("companyId");
CREATE INDEX "Asset_category_idx" ON "Asset"("category");
CREATE INDEX "Asset_status_idx" ON "Asset"("status");
CREATE INDEX "Asset_vendorId_idx" ON "Asset"("vendorId");
CREATE INDEX "Asset_loanId_idx" ON "Asset"("loanId");
CREATE UNIQUE INDEX "Asset_companyId_assetTag_key" ON "Asset"("companyId", "assetTag");
CREATE TABLE "new_MaintenanceTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL,
    "assetId" TEXT,
    "vendorId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "dueDate" DATETIME NOT NULL,
    "completedOn" DATETIME,
    "costCents" INTEGER,
    "recurrence" TEXT,
    "type" TEXT NOT NULL DEFAULT 'PREVENTIVE',
    "requestedById" TEXT,
    "reportedOn" DATETIME,
    "resolution" TEXT,
    "inspectionResult" TEXT,
    "claimStatus" TEXT,
    "claimRef" TEXT,
    "recoveredCents" INTEGER,
    "costMethod" TEXT,
    "billId" TEXT,
    "journalEntryId" TEXT,
    "followUpOfId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MaintenanceTask_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MaintenanceTask_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MaintenanceTask_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_MaintenanceTask" ("assetId", "companyId", "completedOn", "costCents", "createdAt", "description", "dueDate", "id", "priority", "recurrence", "status", "title", "updatedAt", "vendorId") SELECT "assetId", "companyId", "completedOn", "costCents", "createdAt", "description", "dueDate", "id", "priority", "recurrence", "status", "title", "updatedAt", "vendorId" FROM "MaintenanceTask";
DROP TABLE "MaintenanceTask";
ALTER TABLE "new_MaintenanceTask" RENAME TO "MaintenanceTask";
CREATE INDEX "MaintenanceTask_companyId_status_idx" ON "MaintenanceTask"("companyId", "status");
CREATE INDEX "MaintenanceTask_dueDate_idx" ON "MaintenanceTask"("dueDate");
CREATE INDEX "MaintenanceTask_assetId_idx" ON "MaintenanceTask"("assetId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "StorageLocation_companyId_code_key" ON "StorageLocation"("companyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_purchaseItemId_key" ON "InventoryItem"("purchaseItemId");

-- CreateIndex
CREATE INDEX "InventoryItem_category_idx" ON "InventoryItem"("category");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_companyId_sku_key" ON "InventoryItem"("companyId", "sku");

-- CreateIndex
CREATE INDEX "InventoryTransaction_companyId_date_idx" ON "InventoryTransaction"("companyId", "date");

-- CreateIndex
CREATE INDEX "InventoryTransaction_type_idx" ON "InventoryTransaction"("type");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryTransaction_companyId_number_key" ON "InventoryTransaction"("companyId", "number");

-- CreateIndex
CREATE INDEX "InventoryMovement_itemId_date_idx" ON "InventoryMovement"("itemId", "date");

-- CreateIndex
CREATE INDEX "InventoryMovement_locationId_idx" ON "InventoryMovement"("locationId");

-- CreateIndex
CREATE INDEX "InventoryMovement_transactionId_idx" ON "InventoryMovement"("transactionId");

-- CreateIndex
CREATE INDEX "AssetDepreciation_journalEntryId_idx" ON "AssetDepreciation"("journalEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetDepreciation_assetId_month_key" ON "AssetDepreciation"("assetId", "month");

-- Backfill: existing assets depreciate from their in-service date, booked to the category's fixed-asset account.
UPDATE "Asset" SET "depreciationStart" = "inServiceDate" WHERE "depreciationStart" IS NULL;
UPDATE "Asset" SET "accountId" = (
  SELECT la."id" FROM "LedgerAccount" la WHERE la."companyId" = "Asset"."companyId" AND la."code" = CASE
    WHEN "Asset"."category" = 'FURNITURE' THEN '1510'
    WHEN "Asset"."category" IN ('COMPUTER', 'POS', 'SECURITY') THEN '1520'
    WHEN "Asset"."category" = 'LEASEHOLD_IMPROVEMENT' THEN '1530'
    ELSE '1500' END
) WHERE "accountId" IS NULL;
-- Existing maintenance with a cost is a repair; zero-cost history is preventive.
UPDATE "MaintenanceTask" SET "type" = 'REPAIR' WHERE "costCents" IS NOT NULL AND "recurrence" IS NULL;
