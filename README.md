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
| GET | `/api/search?q=` | Search employees, vendors, assets, bills, invoices, compliance items and documents |
| GET | `/api/records/:type/:id` | Read-only preview of a record (`bill`, `invoice`, `loan`, `period`, `employee`, `vendor`, `asset`, `maintenance`, `compliance`, `document`) |
| GET | `/api/me` | Current user (the owner until authentication exists) |
| * | `/api/finance/*` | Accounting module. See *Finance & accounting module* below and `server/src/routes/finance.routes.ts` |
| GET / PATCH / POST | `/api/notifications`, `/:id/read`, `/read-all` | List notifications and mark them read |

### Owner's action items

`server/src/services/actionItems.service.ts` builds the list from live records and sorts it by severity, then by due date:

| Rule | Severity |
|------|----------|
| Vendor bill past due | critical if over 21 days late, else high |
| Customer invoice past due | critical if over 21 days late, else high |
| Vendor contract or insurance ending within 60 days | high if within 45 days |
| Compliance deadline within 30 days | critical if overdue, high within 7 days, else medium |
| Maintenance overdue, or due within 7 days | high-priority tasks rank higher |
| Employee review overdue, or due within 14 days | medium if overdue, else low |
| Closed accounting period awaiting owner review | medium |
| Loan payment due within 14 days | low |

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
