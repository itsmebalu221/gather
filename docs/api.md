# REST API

Base URL: `/api/v1`. Public browsing is anonymous; attendee endpoints require a session. Workspace endpoints resolve the slug to an active organization and require current active membership. Admin endpoints require the independent Super Admin account flag.

Successful JSON: `{ "data": ... }`; paginated collections also return `{ "meta": { "page", "limit", "total" } }`. Errors use `{ "error": { "code", "message", "details"? } }`. Dates are ISO 8601 UTC strings; monetary fields are decimal strings in INR. The shared response model does not expose Prisma exception details.

## Session and CSRF

`POST /auth/login` accepts `{ "email", "password" }`, sets an HTTP-only SameSite=Lax cookie and returns `{ user, csrfToken }`. Production uses a Secure `__Host-` cookie. `GET /auth/session` returns the current user, memberships and CSRF token, or an anonymous session response. There are no browser-stored bearer credentials.

Every authenticated unsafe request must include `X-CSRF-Token`. Browser Origin must equal `WEB_ORIGIN`; cross-site fetches are rejected. Read session state again if the token becomes stale after a new sign-in. Public API mutations use JSON; webhook requests use the raw-body signature flow instead.

## Main resources

| Method    | Route                                                                              | Input / purpose                                                                                             |
| --------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| POST      | `/auth/register`                                                                   | `{ name, email, password }` (12–128 character password)                                                     |
| POST      | `/auth/verify-email`                                                               | `{ token }`, single-use verification                                                                        |
| POST      | `/auth/resend-verification`                                                        | authenticated resend                                                                                        |
| POST      | `/auth/forgot-password`                                                            | `{ email }`, neutral response                                                                               |
| POST      | `/auth/reset-password`                                                             | `{ token, password }`, revokes sessions                                                                     |
| POST      | `/auth/logout`                                                                     | revoke current session                                                                                      |
| GET/PATCH | `/me`                                                                              | current user / `{ name, phone? }`                                                                           |
| GET       | `/me/bookings`, `/me/tickets`, `/me/payments`, `/me/notifications`, `/me/sessions` | current user's records                                                                                      |
| DELETE    | `/me/sessions/:id`                                                                 | revoke own session                                                                                          |
| POST      | `/me/team-invitations/accept`                                                      | `{ token }`; verified invited email only                                                                    |
| GET       | `/me/tickets/:id/pdf`, `/me/payments/:id/invoice`                                  | user-scoped PDF                                                                                             |
| POST      | `/me/bookings/:id/cancel`                                                          | free bookings or reservations with no gateway attempt                                                       |
| POST      | `/me/bookings/:id/refund-request`                                                  | `{ reason }` for confirmed paid bookings                                                                    |
| GET       | `/events`                                                                          | `q`, `category` slug, `location`, `date`, `price=free/paid`, `mode=PHYSICAL/ONLINE/HYBRID`, `page`, `limit` |
| GET       | `/events/:slug`                                                                    | published event; private events need invited session + `invitation` query token                             |
| GET       | `/organizations/:slug`, `/plans`, `/categories`                                    | public projected records                                                                                    |
| POST      | `/organizations`                                                                   | organization profile, unique slug and plan ID; verified user                                                |
| POST      | `/events/:slug/bookings`                                                           | ticket selection, idempotency key and attendees                                                             |
| POST      | `/events/:slug/waitlist`                                                           | optional `{ invitationToken }`                                                                              |
| POST      | `/bookings/:id/checkout`                                                           | create/reuse server-side Cashfree order                                                                     |
| POST      | `/bookings/:id/reconcile`                                                          | check stored order at Cashfree                                                                              |
| POST      | `/invitations/respond`                                                             | `{ token, response: ACCEPTED/DECLINED }`                                                                    |

### Booking example

```json
{
  "ticketTypeId": "a-ticket-type-id",
  "idempotencyKey": "9175e582-dc34-42ba-ac5a-454d2543bbd6",
  "attendees": [{ "name": "Alex Morgan", "email": "alex@example.com", "answers": {} }]
}
```

Use a fresh UUID for a new booking intention. Reuse the same UUID and body after a timeout. Changing the body under an existing key returns 409. A free booking confirms immediately; a paid booking reserves inventory for 20 minutes. Approval-required events issue tickets only after organizer approval.

## Workspace resources

Prefix every route below with `/workspaces/:slug`. All child IDs are rechecked against the trusted tenant, including IDs used in nested relationships. The caller cannot override tenant context with JSON or query parameters.

| Routes                                                                       | Permissions / behavior                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GET /`, `/dashboard`                                                        | workspace context, permission-aware aggregates                                                         |
| `GET /analytics`                                                             | `analytics.view` + analytics entitlement                                                               |
| `GET/POST /events`                                                           | `event.view` / `event.create`; POST uses event + venue + optional first ticket, questions and sessions |
| `GET/PATCH /events/:id`                                                      | tenant-scoped details / validated edits                                                                |
| `POST /events/:id/transition`                                                | `{ status }`, allowed state transitions and publish/cancel permission                                  |
| `POST /events/:id/duplicate`                                                 | creates a new draft with fresh inventory                                                               |
| `POST /events/:id/ticket-types`                                              | decimal price string, quantity and purchase bounds; capacity enforced                                  |
| `PATCH /events/:id/ticket-types/:ticketId`                                   | cannot reduce inventory below sold + reserved                                                          |
| `POST /events/:id/schedules`                                                 | session within event bounds                                                                            |
| `GET /registrations`, `POST /registrations/:id/approve`                      | view / approve permissions                                                                             |
| `GET /attendees`, `PATCH /attendees/:id/notes`                               | directory / restricted internal notes                                                                  |
| `GET /tickets`, `POST /checkins`                                             | `ticket.checkin`; body `{ reference, eventId? }`                                                       |
| `GET /team`, `POST /team/invitations`, `PATCH/DELETE /team/:id`              | granular team permissions; Owner protected                                                             |
| `GET/POST /roles`, `PATCH /roles/:id`                                        | role configuration + custom-role entitlement; system roles immutable                                   |
| `GET /invitations`, `POST /invitations/bulk`, `POST /invitations/:id/remind` | event invitations; bulk JSON `{ eventId, recipients: [{name,email}] }`, max 500                        |
| `GET /finance`                                                               | `finance.view`; latest 500 event transactions, explicitly scoped                                       |
| `GET /refund-requests`, `POST /refund-requests/:id/resolve`                  | `{ approve, resolution }`; finance permission required                                                 |
| `POST /payments/:id/refunds`                                                 | `{ amount, reason, idempotencyKey }`, remaining refundable amount locked and checked                   |
| `GET /payments/:id/invoice`                                                  | tenant-scoped numbered invoice PDF                                                                     |
| `GET /reports/attendees.csv`, `/reports/registrations.csv`                   | export permission + entitlement; cursor streaming across all matching records, formula-safe CSV        |
| `GET /reports/finance.pdf`, `/reports/analytics.pdf`                         | relevant permission + entitlement                                                                      |
| `GET /subscription`, `PATCH /subscription`                                   | billing management; PATCH `{ planId, interval }` selects next renewal                                  |
| `POST /subscription/renew`, `/subscription/cancel`                           | separate subscription checkout / cancellation at period end                                            |
| `GET/PATCH /settings`                                                        | `settings.manage`                                                                                      |
| `POST /files?eventId=:id`                                                    | raw `image/png`, `image/jpeg`, `image/webp`, optional `X-File-Name`, maximum 5 MB                      |
| `POST /files`                                                                | organization logo; settings permission + branding entitlement                                          |
| `GET /files/:id`                                                             | authenticated tenant file access                                                                       |

`GET /media/:id` serves only an image attached to a public event or public organization logo, with no private file metadata. SVG uploads are not accepted.

## Platform administration

`GET /admin/dashboard`, `/organizations`, `/users`, `/subscriptions`, `/plans`, `/revenue`, `/transactions`, `/audit-logs`, `/settings`. `PATCH /admin/organizations/:id` and `/admin/users/:id` change status. `PATCH /admin/plans/:id` changes prices, availability and entitlements. `PATCH /admin/settings` configures support contact and the registration maintenance flag. These endpoints never rely on an organization Owner role to grant access.

## Cashfree webhook

`POST /webhooks/cashfree` receives exact raw JSON, `X-Webhook-Signature` and `X-Webhook-Timestamp`. Signature verification precedes parsing. Only successful payment events confirm orders; duplicate receipts are safe. Refund events update stored refund references. Unknown or mismatched orders fail without issuing tickets. Webhook credentials are never returned to the frontend.

## Operational limits

Dates must be explicit ISO datetimes. Ticket and subscription checkout currently supports INR. List limits are bounded to 100 unless explicitly described above. Numbered invoice PDFs snapshot the seller, buyer and configured inclusive tax. Business-specific fiscal registration/e-invoicing must be configured by the operator. See [implementation scope](implementation.md) for operational acceptance items.

## Production workflow endpoints

Workspace routes below are relative to `/workspaces/:slug` and use the trusted membership context.

| Endpoint                                  | Body/access                                                                                                                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUT /events/:id/questions`               | `event.update`, active entitlement; `{questions:[{id?,label,type,required,options}]}`. Types text/select/checkbox; omitted questions are archived, historical answers retained.                 |
| `PUT /events/:id/schedule`                | `event.update`, active entitlement; `{sessions:[{title,speaker?,startAt,endAt}]}` within event bounds.                                                                                          |
| `DELETE /team/invitations/:id`            | `team.manage`; revoke an unaccepted invitation.                                                                                                                                                 |
| `POST /invitations/bulk`                  | Also accepts `draft:true`; returns `{sent,drafted,skipped}`.                                                                                                                                    |
| `POST /invitations/:id/send`              | `invitation.create`; send an unexpired draft once.                                                                                                                                              |
| `GET/PUT /billing-profile`                | `settings.manage`; legalName, address, taxId, taxLabel, taxRate and invoicePrefix; existing invoices remain unchanged.                                                                          |
| `GET /settlements`                        | `finance.view`; latest 100 recorded settlement rows.                                                                                                                                            |
| `POST /settlements/import`                | `finance.refund`; `{rows:[{gatewayOrderId,gatewayPaymentId,gatewaySettlementId,amount,fee,tax,net,settledAt,utr?}]}`, max 500. References and exact totals must match verified tenant payments. |
| `POST /settlements/sync`                  | `finance.refund`; `{from,to}` max 31 days; reads Cashfree's authoritative ledger. Unsupported net/fee balances are rejected rather than estimated.                                              |
| `POST /subscription/reconcile`            | `subscription.manage`; verifies pending subscription orders using real successful gateway payment references.                                                                                   |
| `GET /subscription/invoices/:id/pdf`      | `subscription.manage`; paid immutable subscription invoice.                                                                                                                                     |
| `GET /analytics/report?from=:ISO&to=:ISO` | `analytics.view` + entitlement; max two years, start inclusive/end exclusive. Finance and registration data require their respective permissions.                                               |
| `GET /reports/:type.csv`                  | Types attendees, registrations, finance, attendance and cancellations. Permission + export entitlement, optional ISO from/to, cursor streaming/backpressure/formula protection.                 |

Ticket type bodies include `salesStart`, `salesEnd` (ISO or null), `minPurchase`, `maxPurchase`, `perAttendeeLimit`, `perAccountLimit`, `visible` and description. Prices remain decimal strings in INR.

Additional public endpoints: `GET /discovery-feed`, `GET /public-index?page=1` (1000 safe public sitemap records per page), `POST /events/:slug/view` (daily visitor deduplication, respects DNT). `/sitemap.xml` is a dynamic index of bounded XML batches.

Super Admin: `GET /admin/operations` returns counts, heartbeat and unsent delivery metadata without message bodies/payloads; `POST /admin/operations/messages/:id/retry` audits retries and refuses messages with an active delivery lease. `GET/PUT /admin/billing-profile` configures the platform seller for future subscription invoices.

Refund webhook references, original order, amount and currency are matched before state changes. Failed/dropped payment webhooks record attempts without downgrading successful orders. Sensitive authentication and invitation email bodies are AES-GCM encrypted at rest. SMTP DELIVERED records provider acceptance; inbox/bounce telemetry is separate.

## Consumer discovery additions

- `GET /events` also accepts `maxPrice` (nonnegative decimal), `until` (exclusive UTC time) and `sort=newest/upcoming`. Price and budget apply to the same visible ticket. Search includes event title, description and venue name. Existing response shape is preserved.
- `GET /discovery-feed?location=City` returns upcoming, corporate, community, free, weekend, tech, trending, locations and organizers. Weekend boundaries use Asia/Kolkata; trending uses real public-event views over seven days. Private/inactive-tenant events are excluded.
- `GET /discovery-config` returns `{campaign: activeCampaignOrNull}`. Expired or invalid configuration falls back to the standard colorful appearance.
- `GET /me/saved-event-ids` returns the signed-in account's IDs. `GET /me/saved-events?page=1&limit=12` returns public event cards plus pagination metadata.
- `PUT /me/saved-events/:eventId` is idempotent and derives the organization from a public event. `DELETE` removes only that account's saved entry. Both require session and CSRF.
- Super Admin `GET/PUT /admin/campaigns` reads/replaces `{campaigns: [...]}` in `PlatformSetting.discoveryCampaigns`. PUT requires CSRF and records an audit. Up to 30 unique schedules have a preset, title, description, safe internal CTA, enabled/animation flags, UTC bounds and priority (0–100). Highest priority wins; then latest start, then identifier. Start is inclusive; end is exclusive.
