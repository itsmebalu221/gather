# Vibrant Canvas revision

This revision supersedes the muted Living Canvas direction. It preserves Gather's existing application and introduces four saturated oil-painted environments, independent lighting controls, recognizable artwork for the six live catalog categories, and richer editorial collections. Booking and operational screens retain calm surfaces.

## Reference research, before implementation

The actual [Blinkit shot index](https://60fps.design/apps/blinkit), [Diwali recording](https://60fps.design/shots/blinkit-diwali-theme-change-lights-interaction) and [Christmas recording](https://60fps.design/shots/blinkit-christmas-section-animation) were opened. Playback and rendered frames of the two recordings were inspected in the browser. Diwali uses a maroon environment spanning location, search and navigation; a gold Change Lights control sits within that environment. Christmas uses a deep green environment and seasonal objects around stable search/navigation. The useful principles are strong background contrast, a canopy that frames the header, direct interaction feedback and short coordinated transitions. No proprietary artwork or animation files were copied.

[Design Duniya](https://www.designduniya.in/blinkit-rocket-challenge.html) describes repeated presses changing light colors. Its lead illustration is explicitly AI-generated, so it was not treated as a real application capture. [Manish Dixit's post](https://www.linkedin.com/posts/dxtmanish_motiondesign-lottie-blinkit-activity-7238857170715295746-6iq8) describes an authored Ganesh Chaturthi header and stroke transitions; the public text was readable, but its embedded animation was not visually inspected. [Vyom Vishwakarma's public account](https://in.linkedin.com/in/weomvishwakarma25092003) describes Bandhani-inspired lights and separate background, header and transition Lottie layers. These descriptions informed layering, not an assertion that those clips were watched.

Additional searches covered animated festive headers, Change Lights, Christmas, Bandhani, category navigation, seasonal UI, Lottie, Zomato mobile design and festive artwork. The [Zomato Holi contributor portfolio](https://www.behance.net/gallery/227200287/Zomato-Holi-2025) supports a richer campaign palette while maintaining normal product structure. The existing licensed Metropolis font was retained, consistent with the geometric approach described in [Zomato's typography article](https://www.zomato.com/blog/defining-our-typography-system/). This is inspiration, not a claim to use Zomato's proprietary font or current complete design system.

The latest attachment contained only the text specification. No portrait image was available to inspect or pass as an image reference. The new images therefore follow the supplied written impasto and oil-painted realism direction.

## Existing holder and composition audit

The prior hero used a pale cream canvas, small amber objects, low-contrast bloom and a still-life composition. Category artwork often used small symbolic objects. Networking fell through to generic community art; webinars used a technology illustration. White collection overlays reduced pigment contrast. The header, artwork and controls therefore had weak visual separation and little immediate feedback.

Source holders were audited in the consumer shell, discovery, cards, event details, digital tickets, attendee pages, auth, onboarding, dashboards, event management, campaign management and shared UI. The machine-readable [holder manifest](vibrant-canvas-holders.json) records page, component, purpose, previous image, topic, dimensions, aspect ratio, exact prompt, new path, fallback and generation status. Authentic event covers, organization logos, QR credentials and the existing brand/functional icons remain intact. Unsupported categories were not added to the catalog.

## Implemented artwork

The built-in image generator produced **25 individual originals**, installed as **42 WebP files** including responsive variants. Published assets total **3,999,824 bytes (3.81 MiB)** across the entire library; this is not the initial page download. Original files remain in `.local/artwork-sources/vibrant/`, and generated originals were copied rather than moved.

The [asset inventory](vibrant-canvas-assets.json) includes all exact generation prompts, source paths, optimized paths, dimensions, file sizes and derivatives. Runtime assets are under `apps/web/public/assets/artwork/vibrant/`, `assets/themes/vibrant/` and `assets/decorations/vibrant/`. The complete visual catalog is `.local/verification/vibrant-canvas/artwork-catalog.png`.

- Four heroes: Indian cultural performance, live guitarist, real outdoor carnival and winter market celebration.
- Six current categories: Arts & Culture, Community, Conferences, Networking, Webinars and Workshops. Each painting contains a dominant relevant subject: dancer, community table, speaker/audience, professional handshake, webinar screen or pottery lesson.
- Seven existing collection holders: weekend, music, campus, technology, comedy, group plans and free public experiences.
- Three transparent physical objects: amber Edison bulb, brass/crimson lantern and crimson/gold ornament.
- Five supporting paintings: calendar, saved plans, search, confirmation tickets and theatre welcome.

No new image remains pending for these holders. Old unused theme/category files remain as historical assets; the four active themes and six current category tiles use the new artwork. Future catalog categories need a matching art registration before launch.

`scripts/prepare-vibrant-art.mjs` preserves originals, optimizes WebP variants and writes the inventory. Hero images have explicit subject-bearing mobile derivatives after removing the left text reserve; category assets have 256/512px sources; collections have 640/1200px sources. Transparent decorations retain alpha. Generation itself uses the built-in tool, not a custom API runner. No image-generation key is needed to run the app.

## Theme and lighting architecture

`canvas-themes.ts` is the typed configuration for four active themes:

| Theme | Environment | Painting and motion |
| --- | --- | --- |
| Festival of Lights (default) | Burgundy `#591C32`, gold and ivory | Classical performance, lanterns, gold sparks and swaying canopy |
| Live Concert | Midnight cobalt `#17233E`, violet and magenta | Guitarist, stage lighting, overhead bulbs and musical particles |
| Color Carnival | Rich coral `#9C302B`, cobalt and gold | Adult festival scene, multicolor lights and confetti |
| Winter Celebration | Deep pine `#143F37`, crimson and gold | Winter market, ornaments, warm lights and controlled snowfall |

Lighting modes are independent: **Golden Celebration, Multicolor Carnival, Ruby Red, Electric Blue, Emerald Festival, Violet and Rose, Static Warm White, Lights Off**. Change Lights advances one mode immediately; the adjacent native selector permits direct selection. A theme supplies its recommended mode until the user selects an override. Theme switching keeps that override. Neither operation navigates or writes to an API.

`LivingCanvasProvider` persists theme, mode, individual light states and manual motion preference in `gather:canvas:v2:everyday` or `gather:canvas:v2:<campaign-id>`. The new version intentionally starts the revised art direction independently of old pastel preferences. Storage-blocked browsers retain in-memory controls. Existing scheduled campaigns still choose the starting theme and can disable motion. Event queries, prices, inventory and authentication are independent of this provider.

`DecorativeCanopy` spans the absolute top of the homepage. Physical painted light bodies, cords, SVG wire geometry, bright filaments, colored glass illumination, localized bloom and a nineteen-light string form separate layers. Seven larger decorations support direct keyboard/pointer toggling. The mobile layout uses four of those larger objects plus a compact fairy string. Off mode removes generated illumination while leaving the physical bodies recognizable. Lights painted into the static scene remain part of the painting; they are not independently animated or switched.

`InteractiveHero` combines the environment, separately controlled canopy, ambient layer, primary painting, foreground decoration, live HTML controls/copy and temporary particles. First artwork appears immediately. The previous scene remains while a requested replacement decodes. Alternate theme paintings load only when selected. Bounded pointer parallax affects only artwork; text, search and controls remain stationary.

## Motion, accessibility and performance

Button feedback takes about 150ms, light color/illumination 300–400ms, the sequential string wave about 800ms plus stagger, theme replacement 650ms and the temporary particle burst under 1.15 seconds. Hanging objects use approximately six-second sway; concert beams sweep slowly. CSS transforms/opacity and small SVG geometry provide the motion without another animation engine or borrowed Lottie files. The search suggestion ticker uses a 3.8-second interval and 260ms transition, pausing on focus, typing, hidden tabs and an offscreen hero.

Reduced-motion preferences, manual pause, Static Warm White, Lights Off and campaign motion restrictions stop decorative animation. Visibility and intersection observers pause work when hidden/offscreen. Large ambient bloom layers are static between interactions rather than continuously animated. Native buttons/selects have accessible names, focus states and stable hit targets; only the inner painted layer sways. Search remains dark text on an opaque ivory surface. Headings and controls remain live HTML. The body and transaction pages retain normal readable surfaces.

## Modified files

- `apps/web/src/lib/canvas-themes.ts`: four themes, eight lighting modes, saturated color sequences and existing campaign mapping.
- `apps/web/src/components/consumer/living-context.tsx`: independent persisted modes, bounded waves/bursts, static/off handling and campaign/visibility restrictions.
- `apps/web/src/components/consumer/living-hero.tsx`: layered canopy, Change Lights, physical objects, keyboard labels and theme scene replacement.
- `apps/web/src/app/living-canvas.css`: rich integrated environment, mobile composition, category art, banner contrast, supporting art and motion.
- `painted-art.tsx`, `illustrations.tsx`, `discovery.tsx` in the consumer component directory: actual category mapping and replacement artwork selection.
- `scripts/prepare-vibrant-art.mjs`: derivative preparation and inventory.
- `scripts/web.mjs`: workspace module lookup for generated chunks when using a local cache junction.
- `tests/e2e/living-canvas.spec.ts`: four-theme accessibility/data checks and independent eight-mode regression coverage.
- New optimized artwork and this report, inventory and holder manifest.

## Verification and review

Final results and the visual rubric are recorded below after the final run. Screenshot artifacts are under `.local/verification/vibrant-canvas/`; broader functional route captures are under `.local/verification/consumer/`. Private ticket/QR screenshots remain local and are not part of the public visual handoff.

No dedicated lint script exists in the repository; a lint pass must not be inferred from typechecking or building. The in-app preview browser became unresponsive after the disk-space incident; final rendered verification uses the explicitly requested Playwright browser tests and inspected screenshots of the actual running application.

## Local setup and remaining external requirements

The C: drive filled during screenshot capture. The rebuildable `.next` directory was moved to `D:/CodexCache/EVNT_BKNG-next-01a263a8` with a junction at its existing project path. This is local cache configuration, not a deployment dependency or source/database relocation. The web launcher supplies workspace module lookup for generated code in that cache. D: must remain available for this local junction; a fresh checkout on another computer builds normally without it.

No new credential is required for the redesign. Real Cashfree processing/webhooks, transactional SMTP, Redis workers, production database/hosting, HTTPS/domain configuration and monitoring still require the owner's setup described in [the launch checklist](launch-checklist.md). No deployment or real paid transaction was performed. Existing user bookings are preserved.
