# Ember & Oak Coffee Co. — Management Platform

Internal management app for **Ember & Oak Coffee Co.**, a fictional single-location independent coffee cafe in Dallas, Texas. It simulates how a real small business runs behind the scenes.

> Status: **foundation only.** Business modules (employees, scheduling, inventory, vendors, purchasing, sales, expenses, documents) come in later chunks.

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

# 3. Create the database, apply migrations, seed baseline data
npm run db:deploy
npm run db:seed

# 4. Start the API (:4000) and web app (:5173) together
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api/*` to the API on port 4000.

Steps 1 and 3 together: `npm run setup`.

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
| `npm run db:seed` | Wipe and re-seed baseline data (idempotent) |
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
  prisma/                 schema.prisma, migrations/, seed.ts
  src/config/             Zod-validated env
  src/database/           Prisma client, seeds/ (data + runner)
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

## Data model

`Company` → `User`, `Department`, `Employee`, `Vendor`, `Document`, `Notification`, `AuditLog` (everything is company-scoped).

- `Employee` optionally links 1:1 to a `User` login and belongs to a `Department`. A `Department` has an optional manager `Employee`.
- `Document` links to a `Vendor` or `Employee` directly, or to any future entity via `entityType` + `entityId`. It tracks `expiresAt` for permits and licenses.
- `AuditLog` is append-only and stores JSON-encoded `changes`.

The seed creates the company, 3 users (owner, GM, bookkeeper), 4 departments, 11 employees (9 active, 1 on leave, 1 terminated), 6 Dallas-area vendors, 5 documents, notifications and audit entries. All of it is fictional.

## Testing

```bash
npm test
```

Server tests recreate `server/prisma/test.db` from migrations on each run and seed it. They never touch `dev.db`.
