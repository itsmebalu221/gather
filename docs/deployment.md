# Deployment

## Cloudflare Workers

Gather uses server-side rendering and an Express API. Deploy the web workspace as a Worker and run the API, background worker, PostgreSQL and Redis on the Node host described below. The Worker keeps browser API requests on the site's origin and forwards `/api/*` to the HTTPS API origin. The backend also serves uploaded media, tickets and payment webhooks.

In **Workers & Pages**, create or connect the **Worker** named `gather` to this repository. If you use another Worker name, update `name` in `apps/web/wrangler.jsonc` to match. For a Git-connected build use these settings:

| Setting                                  | Value                                                             |
| ---------------------------------------- | ----------------------------------------------------------------- |
| Branch                                   | `main`                                                            |
| Root directory                           | `apps/web`                                                        |
| Build command                            | `npm --prefix ../.. ci --include=dev && npm run build:cloudflare` |
| Deploy command                           | `npm run deploy:cloudflare`                                       |
| Build variable `SKIP_DEPENDENCY_INSTALL` | `true`                                                            |

The install runs at the repository root so shared build tools such as TypeScript and dotenv are installed. Use Node 22.12 or newer. Configure these values under the Worker's **Settings → Variables and Secrets**:

- `API_INTERNAL_URL` is the HTTPS origin of the running backend, for example `https://api.example.com`. Use an origin with no extra path and a separate hostname from the Worker. If you use the Compose stack, publish its loopback web service on this hostname through a TLS ingress or Cloudflare Tunnel. The existing Next.js rewrite routes its API traffic to the private Express container.
- `WEB_ORIGIN` is the exact public address of the Worker, for example `https://events.example.com`. Set the same value on the API host for login and checkout. Use one canonical origin for the live site.

Set `WEB_ORIGIN` in **Build variables and secrets** as well for metadata generated during the build. Database, session, Redis, SMTP, storage and payment credentials belong on the API host.

After deploying, verify `/api/v1/ready` through the Worker URL and test sign-in. A 503 with “The Gather API origin is not configured” means the runtime origin is missing or invalid. A 502 with “The Gather API could not be reached” means to check the API hostname, TLS and readiness. If you already run the entire Compose stack, you can also use Cloudflare Tunnel to publish the web service on port 3000 directly.

[Cloudflare Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

## Separate environments and secrets

Use isolated PostgreSQL, Redis, storage, Cashfree accounts/keys, SMTP credentials and application keys for development, staging and production. `.env.example` is for local work; `.env.production.example` is the production template. Actual environment files are ignored by Git and excluded from builds. Keep secrets in your host's secret manager. See [launch checklist](launch-checklist.md) for required accounts and business configuration.

`npm run doctor -- .env.production` reports missing configuration without values. Generate separate random session/mail keys. Retain the mail key for pending encrypted messages; key rotation needs a re-encryption procedure. Development mail uses the session secret only as a fallback; production requires its own key.

## Production Compose

`compose.production.yaml` is a **standalone file**, not an override of the development stack. Install Docker with Compose on your deployment host first. The implementation machine did not have Docker/Redis, so container execution remains a staging acceptance step.

1. Copy `.env.production.example` to a private `.env.production` and replace every placeholder. Set the admin/runtime database passwords consistently in URLs and PostgreSQL variables; use URL-safe random hexadecimal values or percent-encode credentials. Redis URL/password must agree. Set `WEB_ORIGIN` to your exact HTTPS origin with no path/trailing slash.
2. Configure your TLS ingress to the host's loopback port 3000. PostgreSQL, Redis and API have no public port mappings. `/api/v1` is proxied by Next to the internal API. The ingress must overwrite untrusted forwarded headers; API trusts one proxy. Review this boundary if your topology has more proxies.
3. Build and start:

```sh
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml up --build -d
```

PostgreSQL creates `gather_runtime` as a login without superuser/database/role creation privileges. Migrations use `MIGRATION_DATABASE_URL` through a separate one-shot image. The migration job deploys all seven migrations and applies `ops/runtime-grants.sql`; API starts after it succeeds. Runtime cannot modify issued invoices, audits or processed webhook receipts. Reapply grants after every future migration. Initial role creation runs only for a new PostgreSQL volume; an existing database needs equivalent DBA provisioning.

4. Install plan/permission definitions without demo users:

```sh
docker compose --env-file .env.production -f compose.production.yaml run --rm -e SEED_DEMO=false migrate npm run db:seed
```

5. Provision your initial administrator in the migration/administration container. Supply `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` and a unique `BOOTSTRAP_ADMIN_PASSWORD` of 16+ characters through your private environment/secret injection, then run `npm run admin:bootstrap`. Bootstrap refuses to overwrite or upgrade an existing user. Remove the provisioning secret after use. Never enable demo seeding in production.
6. Confirm API `/api/v1/ready`, the Admin Operations heartbeat, private upload read/write, secure cookies, sign-in, owner onboarding and a free booking through your actual HTTPS origin. Production API refuses a database role with superuser/createDB/createRole privileges. Redis-backed rate limiting fails closed on store failure.

Containers run without root and with dropped capabilities/read-only root filesystems. Persist PostgreSQL/Redis and upload volumes. For multiple hosts, choose the S3 adapter or shared private storage; local per-host volumes cannot serve every instance. S3 buckets must stay private; media is served through the API authorization checks. Configure workload IAM where supported, or supply AWS credentials via secrets. Test the actual bucket policy and encryption requirements before scaling.

## Release and provider acceptance

Back up and verify restore before release. Build/scan immutable images, run checks against an isolated database, deploy migrations once, deploy API/worker/web, then route traffic after readiness. For rollback, keep the previous image and use backwards-compatible database changes; do not blindly reverse financial migrations or restore over live transactions.

Set Cashfree sandbox keys, approve your checkout domain and register `https://YOUR_DOMAIN/api/v1/webhooks/cashfree`. Preserve exact raw webhook bytes. Enable payment success, failed/user-dropped and refund status notifications. Verify correct/forged/duplicate webhooks, amount/currency/reference mismatch, lost webhooks, timeout retry, checkout return, partial/full refund and settlement import against your merchant's certified API version.

Orders and refunds use stable idempotency keys. Never release uncertain paid inventory until gateway reconciliation proves the order is terminal. A failed attempt does not imply a failed order, and a browser redirect does not confirm payment. Refund webhooks match the stored order, refund amount and currency. A late payment for a cancelled event records payment for refund review and does not issue usable tickets.

Monthly/yearly subscriptions use manual renewal plus reminders. Plan/interval changes remain pending until verified payment. Recurring mandates need separate [Cashfree merchant eligibility](https://www.cashfree.com/docs/payments/subscription/overview); the recurring flag alone does not activate them. Invoices snapshot configured seller/tax data and use separate EVT/SUB number namespaces. Automatic settlement sync imports provider payment-settlement net values and refuses mismatched balances; handle disputes, split settlements and other adjustments through authoritative statement review.

Test your real SMTP provider with TLS, SPF/DKIM/DMARC and verified sender. Local SMTP acceptance, concurrent leases and retry behavior were tested; provider deliverability was not. SMTP acceptance is the application's DELIVERED status, not proof of inbox delivery. Outbox transport is at least once across a crash after SMTP accepts a message; stable message IDs are included.

Cashfree references: [orders](https://www.cashfree.com/docs/api-reference/payments/latest/orders/create-order), [webhook verification](https://www.cashfree.com/docs/payments/online/webhooks/signature-verification), [reconciliation](https://www.cashfree.com/docs/api-reference/payments/latest/settlement-reconciliation/settlement-reconciliation).

## Backup and restore

Use PostgreSQL client binaries of the same or a newer major version than the source server. Native local development runs PostgreSQL 19; deployment Compose/CI target PostgreSQL 17. Set `PG_BIN` if `pg_dump`, `pg_restore` and `psql` are not on PATH. The verified official client archive was extracted locally under `.local/tools/postgresql19/pgsql/bin`; it is not committed or needed inside the images.

```powershell
$env:PG_BIN = (Resolve-Path .local/tools/postgresql19/pgsql/bin).Path
npm run db:backup
# Choose a DIFFERENT, EMPTY target database before restoring:
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST:PORT/EMPTY_RESTORE_DATABASE'
npm run db:restore -- path/to/backup.dump --confirm-empty
```

Backups use custom format, omit ownership/ACLs and verify archive readability. Restore refuses a database containing tables and restores in a single transaction. `ENV_FILE` selects an alternate environment file; explicit process variables take precedence. After restoring, deploy pending migrations, apply runtime grants, compare business counts, inspect booking/payment/ticket evidence, test application access and only then consider switching traffic. The local drill restored into `gather_restore_check`; the source database was never overwritten.

Encrypt backups, restrict filesystem access, store an off-host copy, include upload/object storage and required encryption keys, and schedule backup/restore drills in your infrastructure. Windows ACLs must restrict files to your operational account; Unix chmod is not a substitute for Windows ACL policy.

## Monitoring and acceptance

Alert on API readiness, repeated 5xx/webhook failures, aged pending payments/refunds, failed/old outbox messages, stale worker heartbeat, Redis persistence and database disk/backup status. Admin Operations exposes safe delivery metadata and audited retries, not secret email bodies. Logs omit request bodies/cookies/authorization and tokens; restrict operational log access because exception metadata and identifiers are still sensitive.

Keep clocks synchronized, use credential rotation and incident procedures, revoke sessions after compromise, define personal-data/mail/view retention, and configure legal/privacy/refund/support information. Optional SMS, WhatsApp and MFA require separate implementation/provider work.

Run `npm run test:load` against staging with explicit `LOAD_ORIGIN`, request/concurrency values and `LOAD_P95_BUDGET_MS`. The shipped 100-request smoke is a regression check, not a prediction of production capacity. Run actual multi-tenant booking peaks and gateway/webhook failure drills before commercial launch.
