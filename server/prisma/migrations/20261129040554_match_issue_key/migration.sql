-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_InvoiceMatchIssue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "billId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT '',
    "poLineId" TEXT,
    "expected" TEXT,
    "actual" TEXT,
    "varianceCents" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL,
    "resolution" TEXT NOT NULL DEFAULT 'OPEN',
    "resolvedOn" DATETIME,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoiceMatchIssue_billId_fkey" FOREIGN KEY ("billId") REFERENCES "VendorBill" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InvoiceMatchIssue_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "PurchaseOrderLine" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_InvoiceMatchIssue" ("actual", "billId", "createdAt", "expected", "id", "message", "note", "poLineId", "resolution", "resolvedOn", "type", "varianceCents") SELECT "actual", "billId", "createdAt", "expected", "id", "message", "note", "poLineId", "resolution", "resolvedOn", "type", "varianceCents" FROM "InvoiceMatchIssue";
DROP TABLE "InvoiceMatchIssue";
ALTER TABLE "new_InvoiceMatchIssue" RENAME TO "InvoiceMatchIssue";
CREATE INDEX "InvoiceMatchIssue_billId_idx" ON "InvoiceMatchIssue"("billId");
CREATE INDEX "InvoiceMatchIssue_type_idx" ON "InvoiceMatchIssue"("type");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
