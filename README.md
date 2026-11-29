# Ember & Oak Coffee Co. — Management Platform

Internal management app for **Ember & Oak Coffee Co.**, a fictional single-location independent coffee cafe in Dallas, Texas. It simulates how a real small business runs behind the scenes.

> Status: **finance & accounting module live.** The database holds 18 months of internally consistent operating history on a double-entry ledger. The owner dashboard, navigation, search, notifications and the full Finance module are live (journal, chart of accounts, payables, receivables, statements, budgets, bank reconciliation, periods). The other sections (Employees, Vendors, …) show live open items plus read-only record views until their modules are built.

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, React Router 7, TanStack Query, React Hook Form, Lucide, Recharts |
| Backend  | Node.js, Express 5, TypeScript (run via `tsx`), Zod, Prisma 6 |
| Database | SQLite |
| Shared   | `@ember/shared`: Zod schemas, enum constants, API envelope types |
| Tests    | Vitest + Supertest (no browser tests) |

## Prerequisites

- Node.js **20.19+** (developed on 25.x)
- npm 10+

## Getting started

```bash
# 1. Install all workspaces
npm install

# 2. Configure environment
cp server/.env.example server/.env
cp client/.env.example client/.env      # optional; the defaults work

# 3. Create the database, apply migrations, seed 18 months of history, verify it
npm run db:deploy
npm run db:seed
npm run db:verify

# 4. Start the API (:4000) and web app (:5173) together
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api/*` to the API on port 4000.

Steps 1 and 3 together (after step 2): `npm run setup`.

## Scripts (run from repo root)

| Command | Description |
|---------|-------------|
| `npm run dev` | API and client in watch mode |
| `npm run dev:server` / `dev:client` | Start one side only |
| `npm test` | Server (API + DB) and client unit tests |
| `npm run typecheck` | Type-check shared, server and client |
| `npm run build` | Generate Prisma client, type-check server, build client to `client/dist` |
| `npm start` | Run the API in production mode |
| `npm run db:migrate -- --name <name>` | Create and apply a new migration after editing `schema.prisma` |
| `npm run db:deploy` | Apply existing migrations |
| `npm run db:seed` | Wipe and re-seed the full business history (idempotent, deterministic) |
| `npm run db:verify` | Re-derive the books from the database and run consistency checks; prints monthly P&L and trial balance |
| `npm run db:reset` | Drop the dev DB, re-apply migrations and re-seed (**destroys data**) |
| `npm run db:studio` | Open Prisma Studio |

## Environment

**server/.env**

| Variable | Default | Notes |
|----------|---------|-------|
| `NODE_ENV` | `development` | `development` \| `test` \| `production` |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `file:./dev.db` | Resolved relative to `server/prisma/` |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `LOG_LEVEL` | `info` | `debug` also logs SQL queries |
| `BUSINESS_DATE` | empty | "Today" for overdue/due-soon rules (`YYYY-MM-DD`). Empty = last day with recorded sales, so alerts stay meaningful whenever the seeded history is run |

The env is validated with Zod at startup. The server refuses to boot if anything is invalid.

**client/.env** (optional)

| Variable | Default | Notes |
|----------|---------|-------|
| `VITE_API_BASE_URL` | empty | Leave empty to use the dev proxy |
| `VITE_API_PROXY_TARGET` | `http://localhost:4000` | Where the dev proxy forwards `/api` |

## Project structure

```
client/                 React app
  src/components/         ui/ (Card, Badge, StatTile, …), layout/, forms/, feature folders
  src/pages/              Route-level screens (thin; compose hooks + components)
  src/layouts/            AppLayout and navigation config
  src/hooks/              React Query hooks (useHealth, useCompany)
  src/services/           apiClient and per-resource API services
  src/types/              Re-exports of shared contracts + UI types
  src/utils/              Formatting helpers (money is always integer cents)
server/
  prisma/                 schema.prisma, migrations/, seed.ts, verify.ts
  src/config/             Zod-validated env
  src/database/           Prisma client, verify.ts, seeds/ (reference data + simulate/ business engine)
  src/routes/             Express routers, mounted under /api in routes/index.ts
  src/controllers/        HTTP in/out only
  src/services/           Business logic and database access
  src/middleware/         validate (Zod), errorHandler, notFound, requestLogger
  src/validators/         Request schemas per route
  src/utils/              AppError, response envelopes, logger
  tests/                  Vitest + Supertest against a disposable test.db
shared/                 @ember/shared (consumed as TS source, no build step)
  src/constants/          Status, role and category enums (single source of truth)
  src/schemas/            Zod schemas and API contract types
  src/types/              API envelope and error types
```

### Conventions

- **Request flow:** route → `validate()` middleware → controller → service → Prisma.
- **Responses:** success returns `{ data, meta? }`. Errors return `{ error: { code, message, details? } }`.
- **Errors:** throw `AppError` for expected failures. Zod errors map to 400, Prisma P2025 to 404, P2002/P2003 to 409, and everything else to 500 (details are hidden in production).
- **Enums:** SQLite has no enum type, so status fields are strings. The allowed values live in `shared/src/constants/statuses.ts` and are enforced by Zod.
- **Money:** always stored as integer cents (`payRateCents`).
- **No hardcoded business data in the UI.** All figures come from the API and database.

## API (current)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | API + database health. Returns 200 when ok, 503 when the database is down |
| GET | `/api/company` | Company profile with active department, employee and vendor counts |
| GET | `/api/company/departments?status=ACTIVE\|INACTIVE` | Departments with manager and active headcount |
| GET | `/api/dashboard/summary?month=YYYY-MM` | KPIs for a period (default: latest closed month) with prior-month comparisons, overdue AP/AR and operations counts |
| GET | `/api/dashboard/trends?months=12` | Monthly revenue, expenses by group, operating income and cash in/out/ending balance |
| GET | `/api/dashboard/expense-breakdown?month=YYYY-MM` | Expenses by account for a period |
| GET | `/api/dashboard/action-items` | Prioritized owner alerts, each linking to its record |
| GET | `/api/dashboard/activity` | Latest company timeline events |
| GET | `/api/search?q=` | Search employees, vendors, assets, inventory, orders, bills, invoices, compliance items, documents, SOPs, incidents, contracts and legal records |
| GET | `/api/records/:type/:id` | Read-only preview of a record (`bill`, `invoice`, `loan`, `period`, `employee`, `vendor`, `asset`, `maintenance`, `compliance`, `document`) |
| GET | `/api/me` | Current user (the owner until authentication exists) |
| * | `/api/finance/*` | Accounting module. See *Finance & accounting module* below and `server/src/routes/finance.routes.ts` |
| * | `/api/hr/*` | HR module. See *Human resources module* below and `server/src/routes/hr.routes.ts` |
| * | `/api/procurement/*` | Procurement module. See *Vendor management & procurement* below and `server/src/routes/procurement.routes.ts` |
| * | `/api/inventory/*`, `/api/assets/*` | Inventory and fixed-asset modules. See *Inventory & fixed assets* below and `server/src/routes/inventory.routes.ts` |
| * | `/api/operations/*`, `/api/legal/*`, `/api/documents/*` | Operations, legal & compliance, and the document library. See *Operations, legal & compliance* below and `server/src/routes/operations.routes.ts` |
| GET / PATCH / POST | `/api/notifications`, `/:id/read`, `/read-all` | List notifications and mark them read |

### Owner's action items

`server/src/services/actionItems.service.ts` builds the list from live records and sorts it by severity, then by due date:

| Rule | Severity |
|------|----------|
| Vendor bill past due | critical if over 21 days late, else high |
| Customer invoice past due | critical if over 21 days late, else high |
| Compliance calendar entry in its reminder window (filings, permit/license renewals, insurance renewals, contract notice deadlines and expirations, inspection follow-ups) | critical if overdue, high if due soon or today, else medium |
| Maintenance overdue, or due within 7 days | high-priority tasks rank higher |
| Maintenance resolved, awaiting a manager's close-out | low |
| Operational task overdue | high for high-priority tasks, else medium |
| Checklist missed in the last 3 days | medium |
| Latest equipment temperature reading out of range | high |
| Open high or critical incident | high (critical: critical) |
| SOP review overdue, or due within 14 days | medium if overdue, else low |
| Employee review overdue, or due within 14 days | medium if overdue, else low |
| Closed accounting period awaiting owner review | medium |
| Loan payment due within 14 days | low |
| Time-off request awaiting a decision | high if it starts within 7 days, else medium |
| Timesheet lines awaiting approval | medium |
| New hire still in onboarding | high if the start date is within 7 days, else medium |
| Vendor invoice on hold (failed three-way match) | high |
| Purchase order awaiting approval | medium |
| Purchase request awaiting review | medium if needed within 3 days, else low |
| Delivery past its expected date | high |
| Stock to reorder (at or below reorder point, nothing on order) or expired on the shelf | high (expensed supplies: medium) |
| Count discrepancy awaiting review | medium |
| Unusual usage (over 1.5× or under 0.5× the 8-week average, at least $25) | low |
| Equipment warranty ending within 60 days | medium |

## Finance & accounting module

The engine is `server/src/services/accounting/`, mounted at `/api/finance/*`. The UI is under `/finance`.

| Area | What it does |
|------|--------------|
| **Money** | Integer cents everywhere. `shared/src/money.ts` parses typed amounts without floats (`"19.99"` becomes 1999), rounds half-up in integer math, and splits totals exactly. The API rejects non-integer amounts. |
| **Double entry** | `posting.ts` is the only code path that writes journal entries. To post, debits must equal credits, there must be at least 2 lines, accounts must be active and the period must be open. Drafts are editable. Posted entries can't be edited or deleted (409); you fix them with **reverse** (a mirror entry, linked to the original) or **correct** (reverse plus an editable draft copy). Entries created by a bill, invoice, payroll run, sales report or loan payment have to be changed on that source record. |
| **Chart of accounts** | 52 accounts with reporting categories. You can create, edit (code and type are locked once used), deactivate and activate them. Control accounts, accounts with a balance, and accounts in the active budget can't be deactivated. |
| **Payables** | Multi-line vendor bills: draft, then **approve** (posts Dr expense / Cr AP on the invoice date, i.e. accrual), then partial or full payments (Dr AP / Cr cash; overpayment rejected), or void (reverses the accrual). Includes aging. |
| **Receivables** | Customers and invoices with quantity × price lines and taxable flags (8.25%). **Issue** posts Dr AR / Cr revenue / Cr sales tax; payments post Dr cash / Cr AR. Includes aging buckets. |
| **Statements** | Income statement (by month, or compared with the prior period), balance sheet (retained earnings computed, balance check), direct-method cash flow (operating / investing / financing, with non-cash disclosure), trial balance, general ledger with running balances, expense report, and budget vs. actual. Each has CSV export (`?format=csv`) and print styles. |
| **Budgets** | Account × month grid; revenue lines are targets and expense lines are limits. You can start from prior-year actuals with a growth %. One active budget per year. Variances show as favorable or unfavorable. |
| **Banking** | CSV statement import with de-duplication and auto-matching (same amount, inside the clearing window). You can match, unmatch or ignore lines, or record a bank-only item as a journal entry. Reconciliation completes only when statement ± outstanding items = book balance and nothing is left unmatched. |
| **Periods** | OPEN, then CLOSED (posting locked), then REVIEWED (owner sign-off). Reopening requires a reason, which is written to the audit log. Depreciation runs once per month for an open period. |

Posting, reversing, approving, paying, period changes and account changes are all written to `AuditLog`. Payroll tax figures are simplified illustrations and the UI says they are not tax advice.

The executive dashboard reads the same engine: posted entries only, cash is checking plus savings, and overdue is computed from due dates. It also raises two finance alerts: an expense over its budget limit, and unmatched bank items.

## Human resources module

The services are in `server/src/services/hr/`, mounted at `/api/hr/*`. The UI is under `/employees`, with tabs for Overview, Directory, Payroll, Schedule, Timesheets, Time off and Documents.

| Area | What it does |
|------|--------------|
| **Overview** | Headcount (total, active, full-time, part-time, seasonal, onboarding). Monthly payroll expense, read from GL 6000 + 6010 for the latest closed month so it matches Finance. Reviews due within 30 days or overdue. Pending time off and timesheets. Milestones for the next six months. Recent payroll runs. |
| **Directory & profiles** | Search by name, ID, title or email, with status, department and type filters. Each profile shows contact, emergency contact, manager and direct reports, compensation, FLSA classification, employment history, the employee file, time off, pay history and year-to-date totals. |
| **Lifecycle** | Create (auto `EO-10xx`, status ONBOARDING, checklist), edit, promote, change pay (with minimum-wage and exempt-salary floors), place on leave or return, and terminate. Termination removes future shifts, cancels pending leave, disables the login and starts an offboarding checklist. Every change writes an `EmploymentEvent` and an audit-log row. |
| **Onboarding** | Eight steps: create, ID, compensation, department, employment agreement (generated from a template with the employee's terms), checklist, handbook acknowledgment, activate. Activation returns 409 with the missing steps until all are done. Seeded example: Kofi Asante (EO-1009) starts 2026-12-07 with onboarding partly done. |
| **Payroll** | `payrollCalc.ts` is pure integer-cent math. Overtime is non-exempt time over 40 h per Mon–Sun workweek at 1.5×; salary is 1/26 of annual, prorated. Estimates: FICA 7.65% each side, a flat federal withholding %, FUTA 0.6% on the first $7,000, TX SUTA 2.7% on the first $9,000. A run is a draft built from *approved* timesheets with editable hours. **Approve** posts the accrual (Dr 6000 per employee, Dr 6010; Cr 2200 net, 2210 FICA + FIT, 2220 FUTA/SUTA) and locks the timesheets. **Pay** posts Dr 2200 / Cr 1000. Runs that overlap, or that include ineligible employees, are rejected. |
| **Scheduling** | Weekly grid by employee and day, with shift overlap rejected, a warning when a shift falls on approved leave, copy-week, and scheduled hours and estimated hourly labor cost. |
| **Timesheets** | Clock entries per week, with OT flags, attendance compared against shifts (on time, late more than 7 min, left early, absent, unscheduled) and approve/reject. Entries that have been approved or paid can't be edited. |
| **Time off** | Vacation, sick, personal and unpaid requests. Approve, deny (a note is required) or cancel. Approved leave shows on the schedule. |
| **Documents** | Fictional markdown documents: employment agreements, job descriptions, the handbook, onboarding records, reviews, training and disciplinary records. They're shown in a viewer. Filing a performance review updates the employee's review dates. |

Plain-language explanations live in `shared/src/content/hrGuide.ts`: gross vs. net pay, employer costs, classifications, overtime, benefits, onboarding and retention. They're shown next to the related figures. **Payroll figures are simplified, educational estimates: this is not tax filing or tax advice.**

## Vendor management & procurement

The services are in `server/src/services/procurement/`, mounted at `/api/procurement/*`. The UI is under `/vendors`, with tabs for Overview, Vendors, Requests, Purchase orders, Receiving, Invoices, Payments and Performance.

**Purchase to payment:** request → review → purchase order → submit → approve → sent to vendor → goods receipt(s) → vendor invoice → three-way match → approval (Dr 1200 Inventory or expense / Cr 2000 AP) → payment (Dr 2000 / Cr 1000). Approval and payment go through the same bill engine as Finance (`payables.ts` → `postEntry`), so AP, cash and statements always agree.

| Area | What it does |
|------|--------------|
| **Vendors** | 17 fictional vendors with a vendor ID (`V-10xx`), contact details, address, category, payment terms, a masked fictional tax ID, W-9 flag, status (active / on hold / inactive) and whether invoices need a PO. Each profile shows contracts, POs, invoices with their match status, payment history with journal links, outstanding and overdue balances, total and 12-month spend, the item catalog (agreed prices) and notes. Vendors on hold can't receive new POs. |
| **Requests** | Anyone can ask for a purchase. The owner approves, or rejects with a required note. An approved request converts to a draft PO at catalog prices. |
| **Purchase orders** | Status runs DRAFT → SUBMITTED → APPROVED → ORDERED → PARTIALLY_RECEIVED → RECEIVED, or CANCELLED. Only drafts can be edited. A PO can't be cancelled once goods have arrived. |
| **Receiving** | Goods receipts (`GR-10xx`) record accepted and rejected quantities. Over-receipt is refused. Receipts record quantities only, and the inventory cost posts when the matched invoice is approved. A new receipt re-matches any invoice waiting on that delivery. |
| **Three-way match** | `matching.ts` compares the PO, goods received and invoice. It flags a **price** that differs from the PO by more than 1% or $0.05 per unit, or a charge that isn't on the PO. It flags a **quantity** billed beyond what was received and not yet invoiced. It flags a **duplicate** with the same invoice number, or with the same amount within 3 days. And it flags a **missing PO** from a vendor that requires one. A mismatched invoice is **never approved automatically**: approval returns 409 (from Procurement or Finance) until you correct the invoice, receive the goods, void the duplicate, or accept the difference with a note, which is audited. |
| **Payments** | Lists outstanding, overdue and due-within-14-days invoices with their terms. You can pay one invoice or a batch, and each payment gets its own journal entry. Payment history links to the ledger. |
| **Performance** | Per vendor: spend (12 months and lifetime), share of spend, PO count, average lead time, on-time %, late deliveries, invoice discrepancies by type, contract end date and status. Supplier concentration shows the top supplier's share and an HHI, with a warning above 30%. |

Seed story: the owner started issuing POs to the five inventory suppliers on 2026-09-01. Each supplier delivery from then on has a PO, a receipt and an itemized invoice, about 50 in all. A few deliveries are late, and two past discrepancies were accepted. Open on Nov 27 is one invoice on hold for each check (dairy price, short cup shipment, duplicate bakery statement, chai with no PO). There's also a late partial delivery, a PO awaiting approval, a draft PO, and requests awaiting review, approved and rejected. Explanations live in `shared/src/content/procurementGuide.ts`.

## Inventory & fixed assets

The services are in `server/src/services/inventory/` and `server/src/services/assets/`, mounted at `/api/inventory/*` and `/api/assets/*`. The UI is under `/inventory`, with tabs for Overview, Stock, Transactions, Alerts, Valuation, Fixed assets and Depreciation. Maintenance moved to `/operations/maintenance`.

**Inventory**
- **Perpetual, weighted-average cost.** Every stock change is an `InventoryMovement` (integer stock units and cents). Quantity per location and value per item are always summed from movements, never stored. The pure math lives in `services/inventory/costing.ts`. An issue is charged round(qty × value ÷ on-hand), and issuing the last unit takes all the remaining value, so an empty shelf never carries stray cents.
- **Stock units vs packs.** Items are counted in their stock unit (lb, gallon, cup) and bought in packs from the supplier's catalog (a 5 lb bag, a case of 1,000 cups).
- **Ledger effects** (all through `postEntry`):
  - Usage: Dr 50xx COGS / Cr 1200.
  - Damage, expiry and count differences: 5050 Inventory Shrinkage & Spoilage.
  - Transfers: move units only, nothing posts.
  - Small purchases paid on the spot: Dr 1200 / Cr card or cash.
  - Cleaning supplies are tracked by quantity only and expensed when bought (6410). The materiality reason is in the guide.
- **Procurement link.** A PO goods receipt puts stock on the shelf at the PO price. GL 1200 follows when the matched invoice is approved; any billed-vs-PO difference, and invoice-only charges such as a fuel surcharge, become a cost adjustment on that item (or go to COGS if the stock is already used). Voiding the invoice reverses that adjustment. So GL 1200 = stock − received-not-yet-invoiced + invoiced-not-stocked, and the overview reconciles this to the cent.
- **Alerts** (computed, never stored):
  - low stock and reorder needed, which counts what is already on order
  - expired stock, from FIFO layers
  - unusual weekly usage
  - unreviewed count discrepancies
- **Reorder.** Selecting reorder alerts creates draft POs grouped by preferred supplier, at catalog prices, with suggested packs to reach par.
- **Transaction order.** Movements must be dated on or after the item's latest activity, so the weighted average can always be replayed.

**Fixed assets**
- **Depreciation.** Straight-line with a full-month convention, in `services/assets/depreciationMath.ts`. Each month charges (remaining depreciable cost) ÷ (remaining months), and the final month takes the remainder, so the total is exactly cost − salvage.
- **Posting.** `POST /api/finance/depreciation/run` posts one entry (Dr 6900 / Cr 1590) and an `AssetDepreciation` row per asset. Accumulated depreciation and book value come from those rows.
- **Editing.** Changing salvage value or useful life applies prospectively, without restating past months. Cost and start date lock once a month has posted (409).
- **New assets** can be funded three ways:
  - a draft vendor bill to the asset account, approved in Payables
  - a card or cash entry that posts immediately
  - "already recorded", with no entry
- **Maintenance** (now under Operations; see below) covers requests, preventive work, repairs, inspections and warranty claims:
  - **Cost on completion:** a draft vendor bill to 6400, a card charge (Dr 6400 / Cr 2050), or covered by warranty.
  - **Warranty claims:** refused (409) once the warranty has expired.
  - **Follow-ups:** a failed inspection opens a follow-up repair, and recurring tasks schedule their next occurrence.
  - **Asset status:** a breakdown can mark the asset under repair until the work is done.

**Seed story**
- **Cutover:** perpetual inventory began with an opening count on 2026-08-31. The small variance to book posted to 5050. Earlier months keep the monthly ratio-based COGS entry.
- **Routine activity:** supplier deliveries are received at PO cost, and usage is recorded at a weekly Sunday count (one COGS entry per week). The two accepted invoice discrepancies became cost adjustments.
- **Write-offs and transfers:** a crushed case of lids in October, past-date milk in November and two retail-shelf transfers.
- **Open on Nov 27:**
  - reorder alerts for 16 oz cold cups, chai (the phone order was never received into stock) and Cafiza cleaner
  - an expired half & half layer
  - a 5 lb espresso count shortfall awaiting review
  - a 16 oz cup usage spike
  - this week's dairy and cup receipts awaiting invoice approval
- **Assets:** all 27 carry per-asset depreciation history behind the monthly entries, and the POS terminals' warranty ends Jan 1, 2027.
- **Explanations** live in `shared/src/content/inventoryGuide.ts`.

## Operations, legal & compliance

The services are in `server/src/services/operations/`, `server/src/services/legal/` and `server/src/services/compliance/`, mounted at `/api/operations/*`, `/api/legal/*` and `/api/documents/*`. The UI is under `/operations` (Overview, Checklists & logs, Tasks, Maintenance, Incidents, SOPs, Daily report), `/legal` (Overview, Compliance calendar, Corporate records, Permits & regulatory, Inspections, Contracts, Insurance) and `/documents`.

**Who did it.** There is no login yet, so every completion, approval and close-out takes the acting employee (`completedById`, `actorEmployeeId`, `reviewerId`). Approving SOPs, closing incidents and maintenance requests, signing the daily report and archiving SOPs need an employee whose app user is a MANAGER or OWNER (409 otherwise). An SOP author can't approve their own revision.

**Operations**
- **Dashboard:** open and overdue tasks, outstanding maintenance by status, the latest temperature reading per unit, inspections, today's checklists, a 7-day completion chart and recent incidents.
- **Checklists & logs.** Templates (opening, closing, daily cleaning, weekly deep clean, equipment temperature log) produce one run per open day; weekly runs fall on Mondays. Runs are created lazily, and earlier unfinished runs become MISSED and lock. Every checked item and reading stores who and when. A reading outside its range needs a note and can raise a HIGH maintenance request on the asset. A run can be signed off only when its required items are done. The pure rules are in `operations/checklistMath.ts`.
- **Tasks** (`OT-1001`…): assign, start, complete (records who and when, plus a note), cancel and reopen. Incident follow-ups become tasks.
- **Daily management report:** sales, labor hours and cost, checklists, temperature exceptions, incidents, maintenance opened and resolved, and tasks, all computed for the day. Only the manager's notes are stored.
- **Maintenance** (`MR-1001`…) moved here from Inventory, and old `/inventory/maintenance` links redirect. Its workflow is OPEN → ASSIGNED (vendor and/or in-house technician) → IN_PROGRESS ⇄ WAITING_PARTS → RESOLVED → CLOSED, plus CANCELLED; the transition table is in `operations/workflow.ts`. **Resolve** records the work and cost exactly as before: a draft vendor bill to 6400, a card charge (Dr 6400 / Cr 2050), or warranty. **Close** is a manager confirming the fix. Cancelling the last open repair puts the asset back in service. The asset page shows its maintenance, equipment-log readings and incidents.
- **Incidents** (`INC-1001`…): date and time, category, severity, location, people involved (employees or named others, with injuries), immediate action, root cause, corrective action and follow-up. HIGH and CRITICAL reports open as investigating. Recording a follow-up creates a task. Closing requires a corrective action and a finished follow-up. An equipment incident can open a maintenance request.
- **SOPs** (`SOP-<dept>-001`…): content lives in numbered revisions: purpose, scope, responsibilities, materials and steps. DRAFT → IN_REVIEW → APPROVED, or sent back as REJECTED with a note. Editing an approved SOP starts revision n+1 while n stays in force. Approval supersedes the old revision and sets the next review date. The history shows a plain-language diff of each revision. "Mark reviewed" pushes the review date out with no changes. SOPs can be archived and restored.

**Legal & compliance**
- **Corporate records:** Certificate of Formation, company agreement, membership-interest ledger (contributions tie to GL 3000), EIN, assumed name and the commercial lease.
- **Regulatory records:** Texas sales tax permit, City of Dallas food establishment permit (with its earlier term), certificate of occupancy, sign permit, CFM and food handler cards (linked to employees), TWC account, federal payroll deposits, new-hire reporting, I-9/W-4, labor posters, workers' comp notice and tax accounts. Renewing a record creates a new term and keeps the old one as superseded.
- **Inspections:** health and fire inspections with scores and cited violations. Uncorrected violations need a correct-by date, which goes on the calendar until each violation is marked corrected.
- **Contracts:** the procurement `VendorContract` rows, extended with contract numbers, parties, non-vendor counterparties, renewal and notice dates, payment terms, total value and the signed document. Status is derived on read: EXPIRING within 30 days of the notice deadline or end date. The contract page shows the year's bills from that vendor.
- **Insurance:** BOP and workers' comp policies with coverage limits, deductibles and premiums, plus the carrier's 6300 premium bills for the term. Binding a renewal creates the next term and extends the contract; it posts nothing, because premiums arrive as bills.
- **Compliance calendar** (`compliance/calendar.ts`): one computed list of filings, record expirations, insurance renewals, contract notice deadlines and end dates, inspection follow-ups and expected inspections, equipment inspections and SOP reviews. Each entry has a stage (UPCOMING / DUE_SOON / DUE_TODAY / OVERDUE) from its reminder window: filings 30/7 days, renewals 60/30 (or the record's lead time), contracts 90/30. Marking a filing done records the confirmation number and schedules the next period on its rule (`DAY_15`, `DAY_20`, `QUARTER_END_PLUS_1`, `ANNUAL_FIXED`), rolled past weekends and federal holidays (`compliance/schedule.ts`).
- **Reminders → notifications.** `syncReminders` turns each entry's stage into one notification per user, keyed `reminder:<entry>:<stage>` so the sync is idempotent. Ops reminders also go to the manager. It runs when notifications are read, after filings change, at seed time, and from `POST /api/legal/reminders/sync`. Reminders for completed obligations are marked read.
- **Documents:** `/documents` lists every non-HR document with what links to it (contracts, records, policies, filings, inspections, SOPs) and renders its text.
- **Disclaimer:** every Legal page states that the records are fictional and that real requirements must be verified with the Texas SOS, Comptroller, City of Dallas, DSHS, IRS and TWC. The guide text in `shared/src/content/operationsGuide.ts` says the same.

**Seed story (as of Nov 27, 2026)**
- **SOPs:** ten procedures. Cash handling is at revision 3, after the August drawer shortage. Closing revision 3 (ice-bin step) awaits review. The equipment shutdown SOP is a draft. The cleaning SOP's annual review is overdue.
- **Checklists:** Nov 1–27 runs on open days (none on Thanksgiving), completed by the scheduled opener or closer. Two were missed: the Nov 23 closing checklist and the Nov 25 cleaning log. RF-003 has read 42–43°F since Nov 20, which ties to the gasket repair now waiting for parts.
- **Incidents:** seven, from the January espresso-machine failure to the open RF-003 food-safety event (follow-up due Dec 4) and an allergen complaint under investigation.
- **Calendar and reminders:** the pest-control notice deadline (Dec 1), the expected health inspection, the 941 deposit and Nov sales tax, BOP and workers' comp renewals (Dec 31) and the overdue SOP review.

## Frontend structure

- **Shell:** charcoal sidebar with 10 sections. On desktop it collapses to an icon rail and remembers that per browser; on mobile it opens as a drawer.
- **Header:** current date, a "books through" marker, global search (⌘K), notifications, settings and the user menu.
- **Dashboard** (`/`, plus `?month=YYYY-MM` for a specific period):
  - financial KPIs (revenue, expenses, operating income, payroll, cash, AP, AR) against the prior month
  - operations KPIs
  - four charts: revenue trend, cash flow, expense trend and expense breakdown
  - Owner's action items and recent business events
- **Charts:** Recharts wrappers in `client/src/components/charts`. Every chart has a legend (when it has two or more series), a hover tooltip and a table view. Colors follow a fixed categorical order validated for color-blind separation: copper, blue, ochre, plum, green.
- **Record links:**
  - Finance: `/finance/{payables,receivables,loans,periods}/:id`
  - Other sections: `/employees/:id`, `/vendors/:id`, `/inventory/{assets,maintenance}/:id`, `/legal/compliance/:id`, `/documents/:id`

  Each renders a read-only record view from `/api/records`.

## Data model

Everything is scoped to `Company`.

| Area | Models |
|------|--------|
| Organization | `Company`, `User`, `Department`, `Employee` |
| Vendors & documents | `Vendor` (terms, contract status and dates), `Document`, `Notification`, `AuditLog` |
| Fixed assets | `Asset` (cost, salvage, useful life, condition, warranty, optional financing `Loan`) |
| General ledger | `LedgerAccount` (chart of accounts), `JournalEntry`, `JournalLine` (debit/credit in cents) |
| Sub-ledgers | `VendorBill` (AP), `Loan` + `LoanPayment` (amortization schedule), `PayrollRun` + `PayrollItem`, `DailySales` (POS Z-reports) |
| Receivables | `Customer`, `CustomerInvoice` + `InvoiceLine`, `CustomerPayment` (NET-30 catering, tied to GL 1100) |
| Payables detail | `VendorBillLine`, `VendorPayment` |
| Budgeting | `Budget`, `BudgetLine` (account × month) |
| Banking | `BankTransaction` (matched one-to-one to journal lines), `BankReconciliation` |
| Operations & compliance | `MaintenanceTask`, `ComplianceItem`, `AccountingPeriod` (open / closed / reviewed), employee review dates |
| History | `CompanyEvent` (timeline) |

Each sub-ledger record points at the journal entry it produced. For example, a `VendorBill` links to its accrual entry and its payment entry, so reports can drill from the GL back to source records.

## Business history (seed data)

**Ember & Oak Coffee Co., LLC** is a fictional single-member Texas LLC in the Bishop Arts District, Dallas. It keeps its books on an accrual basis in USD. All data is fixed as of **2026-11-27**, so every reseed produces the same history.

| Date | Milestone |
|------|-----------|
| Oct 2024 | Business plan |
| Jan 2025 | LLC formed (1/14), EIN issued (1/21), $85k owner capital |
| Feb 2025 | 10-year NNN lease signed, 1,500 sq ft, $8,500 deposit |
| Mar 2025 | $100k SBA 7(a) at 10.25% over 10 years; buildout begins ($68.5k) |
| May 2025 | $22k equipment financing (espresso package), equipment installed, vendors onboarded, team hired and trained |
| Jun 7 2025 | Grand opening (soft open Jun 5) |
| Q3 2025 | First full quarter at a small loss; cash about $10–12k |
| Dec 2025 | Record holiday month |
| Jan–Feb 2026 | Sales slump, ice-storm closure, emergency espresso repair ($2,840), late SBA payment, $15k owner injection |
| Mar 2026 | Dairy supplier +8% price increase, CAM true-up, first raises |
| Apr 2026 | Menu price increase; profitability returns |
| Aug 2026 | Ice machine compressor failure ($1,385) |
| Sep 2026 | Office catering partnership |
| Nov 2026 | 3 overdue vendor bills; insurance renewal quote +12%, with the policy expiring Dec 31 |

The dataset covers:

- **People:** 8 employees (Owner/GM paid by distributions, Assistant Manager, Shift Supervisor, three Baristas, Operations Assistant, Weekend Barista) and 3 users.
- **Vendors and assets:** 17 vendors and 27 assets.
- **Books:** about 1,800 journal entries, 500 vendor bills, 40 biweekly payroll runs, 536 days of sales, and 2 loans with full amortization schedules.

How the history is built:

- `server/src/database/seeds/simulate/` runs the whole history as a pure, deterministic simulation (seeded PRNG) before anything touches the database.
- The ledger builder rejects any unbalanced entry, and the simulation aborts if checking would ever be overdrawn.
- All tunable parameters live in `server/src/database/seeds/constants.ts`: sales targets, tax rates, COGS ratios and owner draws.
- November 2026 is an **open period**: month-end COGS, depreciation and accruals post at close.

`npm run db:verify` checks:

- **Integrity:** foreign keys and orphaned rows.
- **Ledger:** every entry balances and the trial balance is zero.
- **Cash and inventory:** checking is never overdrawn and inventory never goes negative.
- **Sub-ledgers tie to the GL:** AP to unpaid bills, sales tax payable to unremitted collections, loan payables to their amortization schedules, and daily sales, payroll runs and bills to their journal entries.
- **Story facts:** 8 employees, at least 10 vendors, overdue bills present, insurance renewal within 60 days, repairs recorded, dairy price increase visible, 18 months of sales.

## Testing

```bash
npm test
```

Server tests recreate `server/prisma/test.db` from migrations on each run and seed it. `tests/accounting/*` cover money math, posting rules, reversals, AP/AR flows, accrual recognition, depreciation, statement integrity (the balance sheet balances, cash flow ties to cash, net income equals the change in earnings), budgets, bank reconciliation and periods. Tests that write data reseed before and after. They never touch `dev.db`. `tests/seed.test.ts` runs every verification check, reseeds twice to prove idempotency, and asserts the story beats (revenue swings, losing and profitable months, thin early cash, overdue bills).
