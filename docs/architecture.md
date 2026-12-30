# Gather — architecture

## Scope and decisions

Gather is a modular monolith: a Next.js App Router application, an Express REST API, a BullMQ worker, PostgreSQL and Redis. These are independently deployable processes in an npm workspace. Browser requests use same-origin `/api` rewrites, opaque HTTP-only sessions and origin/CSRF validation. The API is the sole authority for business rules. All timestamps are UTC; display uses an explicit timezone. Monetary values are PostgreSQL NUMERIC and Prisma Decimal, serialized as strings.

The four experiences are public discovery, `/app` for attendees, `/org/:slug` for teams and `/admin` for platform administrators. A slug resolves a tenant; current membership and granular permissions authorize access. Platform administration is an independent user flag.

## Trust boundaries

1. Authentication hashes passwords with Argon2id and stores only SHA-256 session/token digests. Sessions expire, rotate at login and can be revoked. Verification/reset tokens are short-lived and single-use. Email is queued through a durable outbox; development mail is visible only through local tooling, never a public token endpoint.
2. Organization middleware resolves a slug, validates active membership and binds a trusted TenantContext. A central repository builds organization-scoped queries. Child lookups always include both tenant and resource ID. Compound foreign keys prevent cross-tenant relationships.
3. Permission middleware and service checks run before mutations. Subscription entitlements are resolved centrally from the selected plan and subscription lifecycle. Limits are checked under transaction locks.
4. Bookings lock ticket inventory in a serializable transaction; inventory is reserved before a paid order is created. Request idempotency keys are scoped to the user. Confirmation creates opaque QR references; check-in uses an atomic state transition and a unique ticket constraint.
5. Cashfree order creation happens on the server. The raw webhook signature is verified before parsing, webhook processing is deduplicated and the order amount/currency/reference is checked. Browser callbacks cannot mark orders paid. Expired reservations are reconciled with the gateway before release.
6. Subscription invoices and attendee payments are separate ledgers. Manual renewal is the default until the merchant's Cashfree Subscriptions eligibility is confirmed. A one-time checkout never silently enables recurring collection.
7. Sensitive changes produce audit records in the same transaction. Logs redact cookies, credentials and tokens. CSV exports mitigate spreadsheet formula injection. Private events never appear in discovery, metadata or sitemap.

## Modules and data flow

`HTTP route → validator → controller → service → tenant repository → Prisma/PostgreSQL`

Cross-cutting infrastructure: authentication, authorization, entitlement checks, error mapping, audit, transaction retry, payment gateway adapter, notification outbox and tenant-aware jobs. Read endpoints project only fields appropriate to their audience. The public API never returns private attendee data. Attendee queries are scoped to the authenticated user rather than organization membership.

## Database ER diagram

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ AuthToken : verifies
  User ||--o{ OrganizationMembership : joins
  Organization ||--o{ OrganizationMembership : owns
  Organization ||--o{ Role : configures
  Role ||--o{ OrganizationMembership : grants
  Role ||--o{ RolePermission : contains
  Permission ||--o{ RolePermission : defines
  Organization ||--o{ OrganizationInvitation : invites
  Organization ||--o{ Event : organizes
  EventCategory ||--o{ Event : classifies
  Event ||--o{ EventSchedule : schedules
  Event ||--o| EventVenue : hosts
  Event ||--o{ TicketType : offers
  Event ||--o{ RegistrationField : collects
  Organization ||--o{ Attendee : maintains
  User ||--o{ Booking : makes
  Event ||--o{ Booking : receives
  TicketType ||--o{ Booking : reserves
  Booking ||--o{ Registration : includes
  Registration ||--o{ RegistrationAnswer : answers
  Registration ||--o| Ticket : issues
  Ticket ||--o| CheckIn : admits
  Booking ||--o{ Payment : charges
  Payment ||--o{ Refund : refunds
  Payment ||--o{ PaymentAttempt : attempts
  Payment ||--o{ SettlementEntry : reconciles
  Event ||--o{ EventView : measures
  Event ||--o{ WaitlistEntry : queues
  Booking ||--o| RefundRequest : requests
  Organization ||--o{ Invoice : snapshots
  Organization ||--o{ InvitationCampaign : sends
  InvitationCampaign ||--o{ EventInvitation : contains
  Organization ||--|| Subscription : subscribes
  SubscriptionPlan ||--o{ Subscription : defines
  Subscription ||--o{ SubscriptionInvoice : bills
  Organization ||--o{ UploadedFile : secures
  User ||--o{ Notification : receives
  Organization ||--o{ ActivityLog : audits
  Organization ||--o{ OutboxMessage : queues
```

## REST API (version 1)

Base `/api/v1`. JSON error envelope `{ error: { code, message, details? } }`. Pagination uses `page`/`limit` with a bounded maximum. Unsafe browser requests require an allowed Origin and session CSRF header. Successful responses use `{ data, meta? }`.

| Audience      | Routes                                                                                                                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `GET /health`, `GET /ready`                                                                                                                                                                           |
| Public        | `GET /events`, `GET /events/:slug`, `GET /organizations/:slug`, `GET /plans`, `GET /categories`                                                                                                       |
| Auth          | `GET /auth/session`, `POST /auth/register`, `/login`, `/logout`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`                                                       |
| User          | `GET/PATCH /me`, `GET/DELETE /me/sessions`, `GET /me/bookings`, `/me/tickets`, `/me/payments`, `/me/notifications`, `POST /me/bookings/:id/cancel`, `GET /me/tickets/:id/pdf`                         |
| Onboarding    | `POST /organizations`                                                                                                                                                                                 |
| Workspace     | `GET /workspaces/:slug`, `/dashboard`, `/analytics`, `GET/PATCH /settings`                                                                                                                            |
| Events        | `GET/POST /workspaces/:slug/events`, `GET/PATCH /events/:id`, `POST /events/:id/transition`, `/events/:id/duplicate`                                                                                  |
| Tickets       | `GET/POST /workspaces/:slug/events/:id/ticket-types`, `PATCH /ticket-types/:id`, `POST /checkins`                                                                                                     |
| Booking       | `POST /events/:slug/bookings`, `POST /bookings/:id/checkout`, `POST /bookings/:id/reconcile`                                                                                                          |
| Registrations | `GET /workspaces/:slug/registrations`, `POST /registrations/:id/approve`, `GET /attendees`, `GET /reports/:type.csv`                                                                                  |
| Team          | `GET /workspaces/:slug/team`, `POST /team/invitations`, `PATCH/DELETE /team/:id`, `GET/POST /roles`, `PATCH /roles/:id`                                                                               |
| Invitations   | `GET/POST /workspaces/:slug/invitations`, `POST /invitations/bulk`, `POST /invitations/:id/remind`, `POST /invitations/respond`                                                                       |
| Finance       | `GET /workspaces/:slug/finance`, `POST /payments/:id/refunds`, `GET /payments/:id/invoice`                                                                                                            |
| Subscription  | `GET/PATCH /workspaces/:slug/subscription`, `POST /subscription/renew`, `POST /subscription/cancel`                                                                                                   |
| Gateway       | `POST /webhooks/cashfree` (raw body, gateway HMAC, no browser session)                                                                                                                                |
| Admin         | `GET /admin/dashboard`, `/organizations`, `/users`, `/subscriptions`, `/plans`, `/revenue`, `/transactions`, `/audit-logs`, `/settings`; `PATCH /admin/organizations/:id`, `/users/:id`, `/plans/:id` |

## Frontend route and layout map

Public layout: `/`, `/events`, `/events/[eventSlug]`, `/organizations/[organizationSlug]`, `/pricing`, `/about`, `/contact`.

Authentication layout: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/onboarding`.

Attendee layout: `/app`, `/app/profile`, `/app/bookings`, `/app/tickets`, `/app/payments`, `/app/settings`.

Organization layout: `/org/[organizationSlug]` with `events`, `events/create`, `events/[eventId]`, `registrations`, `attendees`, `tickets`, `invitations`, `finance`, `analytics`, `team`, `roles`, `subscription`, `settings`.

Administrative layout: `/admin` with `organizations`, `users`, `subscriptions`, `plans`, `revenue`, `transactions`, `audit-logs`, `settings`.

All protected layouts verify the current session through the API. Workspace pages additionally resolve current membership; admin pages require platform authorization. APIs enforce the same rules independently. Loading skeletons, explicit empty states and recoverable error boundaries cover network and authorization failures.

## Deployment and verification

Docker Compose supplies PostgreSQL, Redis, API, worker and Next.js. Migrations run as a separate release step. Production requires TLS, explicit origins, strong session secrets, Cashfree configuration, SMTP, backups and a least-privilege database user. No seeded credentials or development mail transport may be enabled in production.

Tests must cover cross-tenant reads and writes, permission denial, session and CSRF handling, trial expiry, duplicate webhook delivery, financial integrity, inventory races and duplicate check-in. External merchant eligibility, live payments and email deliverability require deployment-specific acceptance checks; a successful local test does not certify production readiness.

## Production infrastructure

The API and worker use a non-superuser runtime role, separate from migration credentials. Runtime grants deny mutation of issued invoices, audit logs and processed webhook receipts. Seven migrations add composite foreign keys and inventory/ledger constraints. The production Compose file is a standalone configuration, with authenticated private Redis, private PostgreSQL, a one-shot migration/grant job, non-root read-only API/worker/web containers and a loopback web port for a TLS ingress.

Sensitive outbox bodies use AES-256-GCM with a separate mail key. Database leases guard concurrent delivery; retries are due-time driven and bounded, with failed delivery visible to admins. Stable message IDs reduce duplicates but SMTP remains at least once across crashes. Reminder pagination and subscription row locks prevent starvation and renewal/status races. Background jobs carry stored tenant identifiers, never arbitrary frontend tenant IDs.

Invoices persist immutable seller/buyer/line/tax snapshots with atomic sequence allocation and separate EVT/SUB number namespaces. Settlement rows reconcile provider net amounts to exact fees/tax; unknown adjustments require review. Local and S3 storage adapters share validated keys and API access checks. CSP nonces are propagated through server rendering and Cashfree SDK loading; private routes and API data remain uncached.

## Consumer marketplace

`components/consumer` separates discovery presentation, original SVG artwork, saved state, digital passes and campaign administration from the existing booking and tenancy services. `SavedEvent` has a unique user/event pair and a composite event/organization foreign key. Account and event deletion cascade saved entries. Private events disappear from saved listings when their visibility changes.

Campaign schedules use the existing platform settings store and audited Super Admin routes. Preset tokens affect the public header, hero and seasonal merchandising. Booking status colors and payment integration remain independent. The browser refreshes campaign configuration every minute and falls back after expiry. Global design tokens and licensed self-hosted Metropolis apply to both consumer and operational pages; organizer/admin layouts retain their data-oriented structure.

The Vibrant Canvas layer adds four local visual themes and eight independent lighting modes above discovery. `LivingCanvasProvider` scopes preferences to the current campaign/everyday context, respects scheduled animation permission and reduced motion, and pauses effects when hidden/offscreen. Painted artwork is served from local WebP assets; changing mood never writes to booking, inventory or payment APIs. See `docs/vibrant-canvas.md` and its asset and holder inventories.
