# Gather

A multi-tenant event platform built with **Next.js App Router, TypeScript, Tailwind, Express, PostgreSQL, Prisma, Redis/BullMQ and Cashfree**. The four interfaces have separate navigation and authorization: public discovery, attendee account, organization workspace and platform administration.

## Run locally

Requirements: Node.js 22+, npm, PostgreSQL and Redis. Copy `.env.example` to `.env` and set a random `SESSION_SECRET` before using real accounts.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run db:generate
```

Start the bundled **development-only** PostgreSQL process in a separate terminal if you do not already have PostgreSQL:

```powershell
npm run db:local
```

It binds to `127.0.0.1:55432` and persists under `.local/postgres`. This avoids the blocked default PostgreSQL port on the development machine. Do not start it while Docker PostgreSQL is using the same port.

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)**. Use that hostname consistently; CSRF validation intentionally requires the configured `WEB_ORIGIN`.

With `SEED_DEMO=true`, the seed creates sample events and these development accounts:

| Experience | Email | Development password |
| --- | --- | --- |
| Organization owner | `owner@gather.local` | `GatherDemo!2026` |
| Super Admin | `admin@gather.local` | `GatherDemo!2026` |

Set `SEED_OWNER_PASSWORD` **before the first seed** to choose a different password. Re-running the seed never resets existing account passwords. Demo account creation is refused in production. The workspace is `/org/forma-collective`. Sample events are labeled; no bookings, revenue, or attendance are seeded.

## Background work and email

Start Redis, set `REDIS_URL`, then run:

```powershell
npm run worker
```

The worker sends the durable notification outbox through BullMQ, reconciles expired payment reservations and refunds, expires invitations and sessions, and sends event, invitation, subscription and waitlist reminders. Without SMTP in development, emails are written to the **private `.local/mail` directory**. The verification/reset link is inside its email file. Never serve this directory publicly. Production requires SMTP and cannot fall back to development mail.

You can also inspect pending local emails without Redis:

```powershell
npm run mail:local
```

This writes queued emails to `.local/mail` for local verification; it does not send real email. Redis/BullMQ is still required to exercise production background processing.

## Docker

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
```

Compose starts PostgreSQL, Redis, a migration job, API, worker and Next.js. The frontend is on port 3000; PostgreSQL is exposed only on loopback at 55432 and Redis at 56379. To seed the Docker database from the checkout, run `npm run db:seed` with the example host database URL. To use the worker from the host against Docker Redis, set `REDIS_URL=redis://localhost:56379`.

Docker was not available on the implementation machine; the native Node/PostgreSQL runtime is the locally verified path. See [deployment instructions](docs/deployment.md) before production use.

## Payments

Configure sandbox `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`. Configure the raw webhook endpoint at `/api/v1/webhooks/cashfree` in Cashfree. Add a valid phone number in the attendee profile before checkout. Browser success callbacks do not confirm bookings: signed webhooks or server-to-server reconciliation do.

Recurring Cashfree merchant eligibility has **not** been assumed. Subscriptions use **manual renewal** and a separate invoice ledger. Selecting a new plan does not grant entitlements until payment is verified. Event payments, refunds and platform subscription revenue remain separate.

## Verification

```powershell
npm run typecheck
npm test
npm run test:integration
npm run build
```

Integration tests use the configured PostgreSQL database, create uniquely named test tenants, and delete only their own fixtures. They cover tenant isolation, RBAC, CSRF, private event visibility, idempotent booking, concurrent inventory, payment settlement, trial expiry and duplicate check-in. Do not point development or integration tests at a production database.

The latest local verification is recorded in [verification results](docs/verification.md). The exact external setup is in the [launch checklist](docs/launch-checklist.md).

`npm run test:e2e` runs Playwright scenarios after local services are running and the development seed is installed. Install its browser once with `npx playwright install chromium` if needed. The browser review during implementation also checks desktop and mobile layouts using the connected browser.

## Repository

```text
apps/web/              Next.js application and reusable interface components
apps/api/src/core/     sessions, tenant context, authorization, entitlements, DB, errors
apps/api/src/modules/  domain routes and services
apps/api/src/worker.ts BullMQ worker and maintenance orchestration
apps/api/tests/        unit and PostgreSQL integration tests
prisma/               relational schema, migrations and development seed
docs/                 architecture, API contract, deployment and implementation scope
tests/e2e/            browser workflow scenarios
```

Read [architecture and ER diagram](docs/architecture.md), [API documentation](docs/api.md), [implementation scope](docs/implementation.md) and [deployment instructions](docs/deployment.md). This is a substantial runnable implementation, not a certification that merchant onboarding, deployment security, external email delivery or every operational edge case has been accepted for a commercial launch.

## Production additions

Editable ordered registration questions, historical answers, sessions/speakers, ticket sales windows and purchase limits; invitation drafts and SMTP status; immutable numbered invoices and tax profiles; validated settlement imports and Cashfree reconciliation; reporting ranges and conversion instrumentation; streaming exports; encrypted authentication/invitation mail, leased retries, PDF attachments and an admin operations screen; private S3 storage; nonce CSP; separate migration/runtime database roles; backup/restore tools and production startup.

```powershell
npm run doctor
npm run db:backup
# Point DATABASE_URL at a separate EMPTY database before this command:
npm run db:restore -- path/to/backup.dump --confirm-empty
npm run test:load
npm run build
npm run start -w @gather/web
```

Backup commands require PostgreSQL client tools of the same or a newer major version than the server on PATH, or `PG_BIN` pointing to their bin directory. Native local PostgreSQL is version 19; Docker/CI target PostgreSQL 17. For the production Compose stack use the standalone instructions in [deployment](docs/deployment.md), not a development Compose override. Credentials, real gateway acceptance, real provider delivery, Docker/Redis execution and deployed S3/TLS acceptance remain setup steps.
