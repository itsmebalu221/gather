# Living Canvas implementation

Historical implementation report. The active visual direction is now [Vibrant Canvas](vibrant-canvas.md).

## Result and scope

Gather now has an integrated painted discovery environment with six interactive moods, physical painted light objects, locally saved appearance preferences and contextual search motion. Golden Evening is the default. The existing Metropolis typography, red functional actions, API contracts, authentication, permissions, event inventory, pricing, booking, payment and QR/PDF mechanisms remain in place.

This extends the [consumer marketplace redesign](consumer-redesign.md). Elaborate artwork and motion are confined to discovery; event details, booking, accounts and operational screens retain calm surfaces and the same working controls.

## Audit and reference review

The running homepage was opened and inspected on mobile, tablet and desktop before changes. Existing discovery, details, saved plans, account, ticket and workspace screenshots/tests supplied the baseline; source inspection covered auth, onboarding, reusable UI, API contracts and image handling. The app remains Next.js App Router/React/TypeScript with TanStack Query, Express and Prisma. No motion library was installed; the existing Sharp dependency produces optimized asset derivatives.

| Existing image holder                               | Implementation                                                                                |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Isolated campaign ticket illustration               | Integrated `InteractiveHero` with a matching full-width canopy/header and painted theme scene |
| Flat vector category tiles                          | Original painted category still lifes; only real database categories are displayed            |
| Generated event fallback posters                    | Painted generic category/collection artwork with live HTML titles and actual event metadata   |
| Organizer-uploaded posters, logos, venue/user media | Existing source and ownership retained; uploaded covers take precedence                       |
| Free/business promotional banners                   | Painted garden/workspace scenes, rendered only when supported by actual discovery data        |
| Saved/search/calendar/confirmation empty states     | Dedicated painted artwork; live accessible text remains separate                              |
| Auth rings and invitation placeholder               | Original painted doorway scene; form behavior unchanged                                       |
| Organizer onboarding                                | Painted welcome artwork alongside the existing verified-account workflow                      |
| Native UI icons and QR codes                        | Existing Lucide icons and actual verification QR images retained                              |

The [Diwali lights reference](https://60fps.design/shots/blinkit-diwali-theme-change-lights-interaction) and [Christmas section reference](https://60fps.design/shots/blinkit-christmas-section-animation) were opened in the browser and their video frames inspected. Their useful principles are a connected decorative header, responsive light feedback and a clear search field whose suggestions move independently of real input. Published descriptions of the [light/dark pulse](https://60fps.design/shots/blinkit-light-dark-mode-toggle-pulse-animation) and [mode-switch transition](https://60fps.design/shots/blinkit-mode-switch-screen-transition) informed short color/particle transitions; those clips are not claimed as separately visually reviewed. Gather uses its own artwork and effects.

Zomato describes its typography approach and Metropolis origins in [Making design collaboration seamless with Sushi](https://www.zomato.com/blog/making-design-collaboration-seamless/). Gather continues to use the licensed Fontsource Metropolis files already installed, not proprietary Okra/Ginger assets.

Baseline screenshots are retained under `.local/verification/living-canvas/before-home-390.png` and `before-home-1440.png`.

## Components and modified files

| Source                                                              | Responsibility                                                                                                    |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/lib/canvas-themes.ts`                                 | Six typed theme definitions, campaign mappings, lighting colors and asset paths                                   |
| `components/consumer/living-context.tsx`                            | Local preferences, campaign scope, reduced motion, visibility, individual lights and transient effects            |
| `components/consumer/living-hero.tsx`                               | InteractiveHero, DecorativeCanopy, InteractiveLight, ThemeSwitcher, ParticleLayer and AnimatedSearchPlaceholder   |
| `components/consumer/painted-art.tsx`                               | Reusable PaintedArtwork and shared artwork mapping                                                                |
| `app/living-canvas.css`                                             | Canvas/paper/lighting tokens, responsive compositions, stable light hit targets, motion and calm page refinements |
| `components/consumer/shell.tsx`                                     | Provider/header/search integration; existing navigation/search results preserved                                  |
| `components/consumer/discovery.tsx`                                 | Integrated hero, paper transition, painted collections and relevant empty states                                  |
| `components/consumer/cards.tsx`, `illustrations.tsx`                | Painted fallback/card/category rendering; uploaded covers retain precedence                                       |
| `components/consumer/campaign-manager.tsx`, `lib/campaigns.ts`      | Scheduled campaign preview uses its mapped painted mood; calm default header colors                               |
| `components/auth.tsx`, `onboarding.tsx`, `ui.tsx`, `app/layout.tsx` | Auth/onboarding/empty artwork, scoped contrast fixes and stylesheet registration                                  |
| `scripts/prepare-canvas-art.mjs`                                    | Non-destructive copy/optimization of generated source images and inventory generation                             |
| `tests/e2e/living-canvas.spec.ts`, `consumer.spec.ts`               | Six new behavioral/asset checks and updated static-motion assertions                                              |
| `apps/web/public/assets/`, `docs/living-canvas-assets.json`         | Actual optimized image files, prompt records, dimensions, byte sizes and derivatives                              |

Abbreviated `components/`, `lib/` and `app/` paths above are under `apps/web/src/`. No backend or schema change was needed for personal visual preferences.

## Artwork actually generated

**38 individual original raster artworks were generated with the built-in image-generation tool**, then copied into the workspace and optimized locally. None are placeholders or hotlinked external images.

| Group                  | Originals | Contents                                                                                                |
| ---------------------- | --------: | ------------------------------------------------------------------------------------------------------- |
| Theme scenes           |         6 | Golden, midnight, botanical, carnival, winter and Festival of Lights                                    |
| Categories             |        12 | Music, comedy, technology, sports, gaming, art, college, workshops, food, culture, business and outdoor |
| Interactive objects    |         7 | Unlit Edison bulb, Indian lantern, unlit diya, ornament, balloon, botanical flower and vinyl record     |
| Collection scenes      |         7 | Weekend, music, campus, technology, comedy, group and free experiences                                  |
| Empty/confirmation art |         4 | Calendar, saved envelope, search/map and ticket/bouquet confirmation                                    |
| Onboarding             |         1 | Painted garden doorway                                                                                  |
| Texture                |         1 | Fine ivory paper grain                                                                                  |

There are **63 published WebP files**: the 38 primary assets, six separately framed mobile hero derivatives twelve smaller category derivatives and seven responsive collection derivatives. Together they occupy approximately **3.50 MiB**. That is the entire library, not the initial page download. The source PNGs are retained under `.local/artwork-sources/`; all runtime files are under `apps/web/public/assets/`.

The [complete asset inventory and prompt set](living-canvas-assets.json) records each generated original and its optimized derivatives. The review catalog is `.local/verification/living-canvas/artwork-catalog.png`. Unused category/collection paintings remain available for future real content; no events or categories were fabricated to fill them.

**Artwork still requiring generation: none for this implementation.** Authentic event/performer/venue media remains organizer supplied. New campaign subjects will need new artwork when introduced.

## Theme behavior and configuration

| Mood                 | Canvas and character                                          | Interaction                                                           |
| -------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| Golden Evening       | Cream `#FBF3E3`, amber, terracotta, brass lantern and foliage | Warm Edison lights, sequential entrance and gentle painted sway       |
| Midnight Concert     | Midnight `#192237`, dusty violet, rose and champagne          | Painted microphone/record, moving stage beams and musical-note bursts |
| Botanical Garden     | Sage `#DDE8D8`, ivory, olive and peach                        | Flower bloom, drifting petals and restrained pointer movement         |
| Celebration Carnival | Coral, butter yellow, powder blue and lavender                | Painted balloons, bunting, gentle floating and confetti bursts        |
| Winter Wonderland    | Ivory `#FAF7F0`, burgundy, pine and champagne                 | Ornaments, warm lights and bounded snowfall                           |
| Festival of Lights   | Cream `#FFF1D8`, saffron, maroon and antique gold             | Indian lanterns, an individually lit diya and a brief light shower    |

Each definition supplies canvas/paper/text/accent/light colors, texture, hero paths, decorations, particle type, suggestions, entrance and idle settings. Core success/warning/error meanings do not change.

“Change the vibe” cycles all six moods without navigation or an API write. Artwork, canopy objects, atmosphere, search copy, accent and particle treatment change together. User-triggered color/reveal transitions take about 620ms and bursts expire after 850ms. Only the selected alternative artwork is loaded on a switch; the previous scene remains while the new image decodes. The initial page does not fetch all six theme libraries.

Personal state uses `gather:canvas:v1:everyday` or `gather:canvas:v1:<campaign-id>`. Mood, light color, individual light states and static preference persist. A blocked storage environment still supports in-memory controls. Changing mood does not change event results, prices, inventory or booking availability.

The existing scheduled campaign service retains authority over title, description, CTA, dates, priority and animation permission. Its eight seasonal presets map to these six environments through `campaignVibes`; the admin preview shows that mapped artwork. Personal choices for one campaign do not override another campaign's defaults. Expiry returns to the everyday preference/default. A campaign with animation disabled shows a static control state and still allows mood selection.

Lighting has warm white, champagne, rose, lavender, multicolor and off modes. A light retains its painted body when dimmed. Separate filament, bloom and ambient layers respond to state; the ambient level reflects the proportion of lit objects. Clicking a physical light while the master color is off lights that individual object. Button hit targets remain fixed while their painted children sway, and focus/hover pauses that sway.

## Motion, accessibility and performance design

Motion is CSS transform/opacity animation, small SVG particles and a 260ms Web Animations search transition. No Three.js, WebGL, Framer Motion or proprietary Lottie asset is required. Pointer movement changes only decorative layers, within a 12px horizontal/8px vertical total range, using requestAnimationFrame and no continuous React state updates.

OS reduced motion and the manual static preference stop idle/reveal/search motion and parallax. Document visibility and an IntersectionObserver pause animation when the tab or hero is inactive. Search suggestions change every 3.8 seconds and pause on focus, input, hidden tab, offscreen hero or reduced motion. The input keeps its permanent accessible label and original real autocomplete/keyboard behavior.

Painted decorations use empty alt text/aria-hidden; interactive objects have native buttons, state labels, keyboard activation and stable touch areas. Focus colors adapt to light/dark canvas contrast. Artwork remains complete in static mode. Navigation, text and purchase actions do not move with pointer effects. Mobile uses a smaller canopy, a separately framed hero image, relocated controls, safe-area navigation and an independent professional booking bar.

Critical hero images use eager/high-priority loading and appear without an initial opacity reveal. Mobile hero files use a 512×640 composition; collections have a 640px responsive variant. Other imagery is lazy where appropriate, has reserved dimensions and uses responsive category variants. Alternative themes load on demand. Artwork/cards remain memoized and offscreen discovery sections defer layout. All images are served locally; running the application needs no image-generation API credential.

## Adding a seasonal mood

1. Generate an individual scene and any new physical objects using the shared oil/gouache direction and prompt examples in the asset inventory. Keep typography in HTML, preserve real transparency for layered objects, and generate unlit light bodies separately from effects.
2. Copy source PNGs into the workspace. Add their source/target entries to the local generation registry, then run `node scripts/prepare-canvas-art.mjs` to create WebP/mobile/category variants and the inventory. Runtime builds consume the published assets directly; source regeneration is not a deployment prerequisite.
3. Extend `VibeId`, `canvasThemes` and `vibeOrder`. Set actual paths, readable colors, suggestions, particle/idle/entrance configuration and interaction objects. Reuse the existing effects or add a small CSS/SVG effect; keep a complete static composition.
4. Map a scheduled campaign preset in `campaignVibes` if needed. Use **Admin → Settings → Discovery campaigns** to schedule its dates, copy, priority and animation permission. No backend is needed for a purely personal local mood; changing the persisted campaign enum requires coordinated API validation changes.
5. Extend the browser tests and inspect desktop/mobile artwork, keyboard interaction, all lighting modes, reduced motion, hidden/offscreen behavior and network loading. Re-measure production performance with the final assets.

## Verification and limits

- Optimized production build and both workspace typechecks pass. No lint command is configured in this repository.
- 12 unit tests pass; 34 API integration tests pass. The real Redis/BullMQ test is explicitly skipped because Redis is unavailable locally.
- The full 16-case browser suite passes. After the final image/loading optimization, all eight affected responsive, artwork, interaction and booking cases pass again.
- All requested widths (320, 375, 390, 430, 768, 1024, 1280, 1440, 1920) pass overflow checks. Six moods are captured at 390/1440 and pass the selected WCAG 2 A/AA, 2.1 A/AA and 2.2 AA automated rules. Home/discovery/details, attendee pages, admin settings, campaign presets, review and QR passes retain their accessibility checks. Separate sign-in/registration/onboarding audits pass at 390/1440 after contrast corrections.
- All 38 original asset records decode and exist locally, and visible decorative assets load without errors. Initial discovery requests only the active mood's artwork, rather than all six libraries. Theme cycling causes no API write and leaves visible event/pricing data unchanged.
- Actual booking regression creates a disposable event, publishes its custom form/schedule, completes guest details and review, confirms a free booking, verifies QR/PDF/calendar downloads and removes only its own fixtures. Existing user bookings are preserved.
- `npm audit --omit=dev` reports zero known production dependency vulnerabilities at verification time.
- Screenshot/artifact directory: `.local/verification/living-canvas/`; broader page screenshots remain under `.local/verification/consumer/`. Before/after home, all six moods, the 38-asset catalog, auth, event details, booking review and digital passes were visually inspected on desktop/mobile. Screenshots of private QR passes are local artifacts and are not public ticket-sharing features.

This is targeted automated accessibility and browser coverage, not an independent WCAG certification. The main painted scene is imagery; separate foreground/canopy objects provide the interactive hit areas. Synthetic Lighthouse measurements follow below; they do not establish field INP or deployed network performance.

Assigned-seat maps, artist entities, coupons, event age/language fields and public ticket sharing remain outside the existing backend model. They were not fabricated. General admission, group attendee inputs, approval, waitlist, private invites, custom questions, inventory rules, Cashfree, refunds, QR/PDF delivery and tenant/admin permissions remain intact.

There are no new service credentials required for Living Canvas. Production merchant keys/webhooks, SMTP/DNS, hosting/TLS, database/Redis/worker setup, secrets, storage and backup acceptance still require your accounts and infrastructure. See the [launch checklist](launch-checklist.md).
