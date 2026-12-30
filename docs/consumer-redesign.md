# Consumer redesign implementation

This marketplace foundation is now extended by [Vibrant Canvas](vibrant-canvas.md), which contains the current artwork, independent lighting system and verification. [Living Canvas](living-canvas.md) remains a historical report.

## Audit and implementation plan

The existing frontend is Next.js 16 App Router with React, Tailwind, global CSS, React Hook Form/Zod, TanStack Query and Lucide. Express/Prisma owns tenant access, booking inventory, approval, payments, refunds, email and QR validation. Public routes live under `/`, `/events`, `/organizations` and `/pricing`; attendee routes under `/app`, workspaces under `/org/:slug`, and independent Super Admin routes under `/admin`.

The existing public homepage is a large marketing hero followed by repeated card grids. Cards lack saved actions and use an organizer-specific fallback poster. Search has no suggestions or history. Mobile has no consumer bottom navigation. Tickets and profiles inherit an operational dashboard layout. The existing native dialogs, query/error handling and payment integrations are reusable. There is general-admission inventory and ticket tiers, but no assigned-seat data model, discounts, event language/age fields or real-time seat map; the redesign must not invent those.

Implementation sequence:

1. Centralize spacing/type/color/motion tokens; use the user's revised colorful direction: sunny yellow navigation, berry-red actions, pink campaigns and distinct pastel category worlds. Self-host licensed Metropolis through Fontsource.
2. Build original SVG category, campaign and poster artwork, shared marketplace components, skeletons and accessible interactions.
3. Replace the public shell, location/search navigation and homepage with compact, data-driven discovery. Add query-persistent filters, complete pagination, varied collections and meaningful empty/error states.
4. Preserve event and booking API calls while improving ticket selection, mobile booking bar, review, digital passes, profile and calendar actions.
5. Add actual account-backed saved events and persisted admin campaign scheduling through small additive endpoints; do not fabricate functionality or inventory.
6. Align attendee, organizer and admin typography/tokens without consumer decorations in operational dashboards.
7. Run functional regression, production build, keyboard/accessibility and responsive checks at all requested widths; inspect screenshots and report measured performance honestly.

## Reference observations

The live Blinkit page uses a compact location/search header, a short contextual banner, tightly arranged merchandising and recognizable object art. District separates navigation from discovery and gives posters and concise date/venue information priority. Zomato's current public page is app-focused; its strong geometric typography and disciplined visual focal points inform Gather without copying its full-height hero. Gather uses its own logo, copy, SVG artwork and event inventory.

References: [Blinkit](https://blinkit.com/), [District](https://www.district.in/), [Zomato](https://www.zomato.com/). Font license: [Fontsource Metropolis](https://github.com/fontsource/font-files/blob/main/sources/metropolis/license.txt).

## Implemented experience

The user's follow-up explicitly replaced the original green brand direction. The default now uses a yellow header, berry-red actions and logo, a pink campaign, violet ticket art, and distinct yellow, peach, sky, mint and lilac category/poster treatments. Green remains a semantic confirmation/availability color.

- Homepage: compact campaign, original illustrated categories, real upcoming/weekend/trending/free/community/tech collections, wide editorial cards, compact lists, organizer and city discovery. Empty collections are omitted. Popularity derives from stored public views, with no fabricated ratings or scarcity.
- Discovery: keyboard search suggestions, five recent searches, 300ms debounce, manual city selection, URL filters for category/city/format/date/free/paid/budget/sort, pagination, skeletons, retry and empty states. Browsing needs no GPS permission.
- Event details: original fallback poster or organizer image, save/share, actual duration/schedule/venue/organizer/policy/FAQ, sale-window awareness, sticky desktop ticket panel and mobile booking bar. Private invitation URLs are never copied by the share action.
- Booking: existing ticket/quantity/custom-question inputs, guest details, editable review with exact total, original Cashfree checkout, confirmation and error paths. No reservation is created at the review step. Server validation and idempotency remain authoritative.
- Attendee: consumer navigation, account overview, saved plans, bookings, payments, profile/security and digital passes. Passes retain the existing QR and PDF; calendar exports use escaped, folded UTF-8 iCalendar with UTC times.
- Organizer/admin: shared typography and controls, readable operational layouts and improved contrast. Permissions and original event, finance, analytics, reporting and team workflows remain intact. Super Admin settings now include real campaign schedules.

## Reusable components and files

| Files                                                                                                                               | Responsibility                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/components/consumer/shell.tsx`                                                                                        | ConsumerHeader, GlobalSearch, LocationSelector, PublicShell, MobileNavigation                                                                          |
| `consumer/cards.tsx`                                                                                                                | SaveButton, EventPoster, MarketplaceEventCard (standard/compact/featured), CategoryTile, EventCollection, SectionHeader, EventSkeletons, ConsumerEmpty |
| `consumer/discovery.tsx`                                                                                                            | CampaignHero, Landing, Discovery, SavedEvents                                                                                                          |
| `consumer/illustrations.tsx`                                                                                                        | 14 original category/celebration SVG variants and contextual decorations                                                                               |
| `consumer/state.tsx`                                                                                                                | Persisted city, debounce, account-backed saved mutations and campaign query                                                                            |
| `consumer/digital-ticket.tsx`, `lib/calendar.ts`                                                                                    | DigitalTicket and private calendar download                                                                                                            |
| `consumer/campaign-manager.tsx`, `lib/campaigns.ts`                                                                                 | Schedule editor/preview and eight preset definitions                                                                                                   |
| `app/consumer.css`, `app/layout.tsx`                                                                                                | Shared tokens, responsive consumer styles and self-hosted font imports                                                                                 |
| `components/public.tsx`, `ui.tsx`, `shell.tsx`, `attendee.tsx`, `event-detail.tsx`, `admin.tsx`, `lib/api.ts`, `app/saved/page.tsx` | Existing route integration, preserved forms/workspaces, pagination response helper and saved route                                                     |
| `apps/api/src/modules/public/routes.ts`, `public/campaigns.ts`, `users/saved-events.ts`, `src/app.ts`                               | Additive discovery, saved-event and audited campaign APIs                                                                                              |
| `prisma/schema.prisma`, `prisma/migrations/202612110007_consumer_saved_events/migration.sql`                                        | Account-owned SavedEvent with composite tenant relation and unique user/event pair                                                                     |
| `apps/api/tests/unit.test.ts`, `production.test.ts`, `tests/e2e/*`                                                                  | Business/security, calendar, campaign, booking, responsive and accessibility regression                                                                |
| `package.json`, `apps/web/package.json`, `package-lock.json`                                                                        | Licensed font dependency and development-only accessibility/performance tools                                                                          |
| `docs/api.md`, `architecture.md`, `deployment.md`, `launch-checklist.md`, this report                                               | Contracts, architecture, migration/setup and redesign handoff                                                                                          |

`consumer/` above is relative to `apps/web/src/components/`; `lib/` and `app/` are relative to `apps/web/src/`.

## Design system and artwork

The central token block is in `consumer.css`: brand `#bc1b32`, hover `#b51830`, soft `#fff0f2`, sunshine `#ffe15a`, text `#252128`, secondary text `#625b63`, white/subtle surfaces, semantic success/warning/error/information, 4px spacing steps, 8px controls, 12px posters, 16px banners, 22px sheets, and 140/220ms motion. Existing `--forest` references alias the new brand token for compatibility.

Metropolis Latin 400/500/600/700/800 comes from Fontsource and is served locally with `font-display: swap`; each WOFF2 file is approximately 24–27KB. System sans-serif handles unavailable glyphs. No proprietary Okra/Ginger files or copied reference assets are used. Original SVG objects cover music, tech, comedy, sports, workshop, college, culture, gaming, business, art, food, family, community and celebration. Their small vector shapes share viewing angle, silhouette and restrained depth. Decorations include ribbons, stars, snow, circuits, diyas, music, campus bunting and Holi color motifs; all are hidden from assistive technology.

Desktop uses bounded multi-column content, sidebar filters and a sticky booking panel. Mobile uses a two-row header, scrollable categories, two-column posters, compact lists, bottom sheets, safe-area navigation and a separate event booking bar. Responsive rules include narrow 320px layouts, tablet transitions and 1920px bounds. Reduced-motion preferences disable decorative movement and sheet/hover transitions. Dialogs have names/descriptions, native focus trapping and Escape dismissal; review receives focus; skip links, labeled controls, live status, visible focus and non-color status labels are retained. Touch controls are enlarged, including saved actions. Visible city labels and account initials are included in accessible control names for speech input.

## Seasonal campaigns

Eight presets: Colorful Gather (`evergreen`, retained API identifier), New Year, Christmas, Diwali, Holi, Music, Tech and College. Each defines accents, header/hero/text colors, appearance, original hero artwork/decorations and promotional banner copy. Preset banners render only alongside available discovery data. Semantic booking and payment states remain independent.

To schedule a campaign, sign in with your separate Super Admin account, open **Admin → Settings → Discovery campaigns → New campaign**, select a preset, enter title/description/internal CTA, set dates (shown in Asia/Kolkata), priority and optional animation, preview, then save. Disable it to retain a draft. Highest priority wins; equal priority uses newest start then ID. Start is inclusive and expiry exclusive. Browsers refresh within a minute and return to Colorful Gather when no schedule is active. The default is active locally; verification fixtures are removed.

To introduce a new visual preset, extend `CampaignTheme`, `themePresets`, the API enum and the unit/browser preset tests together. Add original artwork in `illustrations.tsx`; keep status colors unchanged. Banner copy/artwork is code-configured per preset; the admin editor schedules and edits the hero/CTA rather than uploading arbitrary campaign assets.

## Preserved behavior and limits

Existing session/CSRF/authentication, verified email, tenant permissions, general admission and ticket tiers, per-account limits, group attendee inputs, private invitations/RSVP, custom questions, approvals, waitlists, inventory/concurrency, 20-minute holds, Cashfree orders/webhooks/reconciliation/refunds, PDF/QR check-in, invoices/tax, email, subscriptions, analytics and operational screens are preserved. QR validation payloads are unchanged. No external transaction or message is sent by the redesign.

Assigned seats, real-time seat maps, discounts/coupon rules, event language/age restrictions, artist entities and public ticket sharing do not exist in the current model. They require product/backend work before those controls can be shown. Existing descriptions and schedules carry organizer-supplied details. Search supports event, category and venue-name matches; it does not invent artist search. Location is manual, not GPS-derived. Campaign colors and promotional copy are curated code presets rather than arbitrary admin CSS.

Production launch still requires Cashfree merchant keys/domain/webhooks, SMTP/DNS verification, production hosting/TLS, PostgreSQL/Redis/worker setup, secrets, storage/backup configuration and operator/business acceptance. See [launch checklist](launch-checklist.md) and [.env.production.example](../.env.production.example). Redis/Docker orchestration and real merchant/provider acceptance cannot be validated in this local environment. Apply all seven migrations, regenerate Prisma, and reapply runtime grants during deployment.

## Verification

- `npm run build`: API TypeScript and optimized standalone Next build pass. `npm run typecheck`: both workspaces pass. There is no configured lint script.
- `npm test`: 12 unit tests pass, including campaign boundaries/unsafe links and Unicode-safe calendar export.
- `npm run test:integration`: 34 integration tests pass; one real Redis/BullMQ test is explicitly skipped because Redis is unavailable. Added coverage checks account ownership/idempotency/private-event hiding, same-ticket budget constraints, malformed filters, admin/CSRF restrictions and audited campaign persistence.
- `prisma migrate status`: all seven local migrations are applied. `npm audit --omit=dev`: zero known production dependency vulnerabilities at verification time.
- The browser suite covers creation/publishing/custom questions/schedule, booking review/confirmation, actual QR/PDF/calendar, auth and protected workspaces, original finance/analytics/settings, keyboard suggestions, real saved events, city/filter persistence, all nine requested widths, campaign expiry and reduced motion.
- Automated accessibility scans include WCAG 2 A/AA, 2.1 A/AA and 2.2 AA rules on home/discovery/details at 390/1440, account/tickets/profile/saved at both widths, admin settings, booking review and issued passes, and every seasonal preset. This is targeted automated coverage and manual keyboard/visual review, not a complete accessibility certification.
- Screenshot artifacts: `.local/verification/consumer/`. Captured home/discovery/details at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920, plus account/profile/saved, campaign editor/presets, booking review and digital passes. Full-page captures paint offscreen sections for review; normal browsing defers that layout work. Desktop and mobile home, discovery, details, review and digital passes were visually inspected; the opaque dialog surface, sticky action positioning, narrow-screen typography and text contrast were refined from those checks.
- Performance improvements include Latin WOFF2 self-hosting/swap, original lightweight SVG art, stable image dimensions, eager/high priority cover loading on event detail, lazy cards, debounced queries, memoized artwork/cards, route splitting and deferred offscreen section layout. Final production Lighthouse measurements follow below. Local synthetic results do not establish field INP or deployed network behavior.
