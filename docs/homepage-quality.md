# Gather homepage quality correction

## Findings

The offscreen discovery styles assigned `content-visibility: auto` and a 500 px intrinsic height to every event collection, the city directory and the organizer invitation. A fresh full-page mobile capture showed several white blocks in their place. When those sections rendered after scrolling, the community section measured 292 px, the organizer section 149 px and the previous city section 269 px. At desktop the organizer section measured 160 px after rendering. The homepage now lays out those sections at their real heights. Empty event collections already returned nothing. The promotion group now also returns nothing when both of its data sources are empty.

All six category images returned and decoded correctly in the reproduction, including the Webinar laptop and Workshop pottery paintings. The two reported blue rectangles could not be reproduced after loading. The category rail did rely on lazy loading for images beyond the mobile viewport. All six paintings now load eagerly at responsive sizes, and mobile shows all six in a two-row grid. Event and city artwork below the fold still uses lazy loading.

The supplied attachment contains the written brief. The original screenshot and oil portrait are not present in that attachment. Before screenshots were captured from the live project. The retained guitarist and category paintings follow the existing impasto direction.

## Changes

- **Campaign.** Live music is the default. A warm editorial canvas spans the content header, search, navigation and campaign. The guitarist's portrait, microphone and instrument fit inside separately composed desktop and mobile assets. The side-by-side grid gives the painting and headline balanced space. Existing scheduled campaigns and saved scene preferences still apply.
- **Lighting.** One Change lights button cycles warm amber, cobalt and magenta. The source, local reflected highlight and directed beam change together. The effect stays with the painted stage fixture and respects reduced motion. Previous preferences for colors still available are read from the existing storage key. Other old colors fall back to warm amber.
- **Promotions.** Free events and Business & networking now use dark text on their own yellow and lavender surfaces. The two original paintings use transparent boundaries and sit in a separate column beside live text. On mobile the banners stack at the full available width. Scheduled promotions use a neutral text surface as well.
- **Discovery.** Sections normally have 28 px of separation, with compact gaps between cards. A section with one event uses a compact card capped at 610 px. The first collection still comes directly after categories. The five city cards link to the existing location behavior and retain the live event counts.
- **Accessibility.** The skip link is clipped when idle, revealed by visible keyboard focus and transfers focus to the start of the content. Controls have accessible names and hold their hit area. Artwork that duplicates adjacent labels is decorative. Landmark images have descriptive alternative text.
- **Image holders.** Live category paintings, generated event fallbacks, collection art, authentication, onboarding, confirmation, empty and saved results were audited alongside the actual homepage. Organizer event covers take precedence. An unavailable organizer cover falls back to the relevant category painting. Organizer logos, ticket QR codes and campaign previews retain their original sources.

## Shared tokens

| Role                                              | Color                                                 |
| ------------------------------------------------- | ----------------------------------------------------- |
| Brand and hover                                   | `#BA193B`, `#96132F`                                  |
| Primary and secondary text                        | `#27211F`, `#62605C`                                  |
| White, warm white and neutral surface             | `#FFFFFF`, `#FFFCF7`, `#F8F6F2`                       |
| Border and editorial canvas                       | `#EAE6E1`, `#F4E5CE`                                  |
| Celebration, cobalt, emerald, terracotta and plum | `#FFD76A`, `#284BB8`, `#198A69`, `#C65C3D`, `#382363` |
| Success and error                                 | `#167D52`, `#C6283D`                                  |
| Free banner heading and copy                      | `#49300E`, `#624519`                                  |
| Business banner surface, heading and copy         | `#DDD0F5`, `#382363`, `#51416A`                       |

## Artwork and files

Seven new images were generated individually and optimized as WebP through `scripts/prepare-homepage-art.mjs`. Two transparent banner paintings show a public park concert and a conference. Five small landmark paintings depict Vidhana Soudha, Chennai Central, Charminar, the Gateway of India and Shaniwar Wada. They are stored in `apps/web/public/assets/artwork/homepage/`. The inventory contains prompts, original and runtime paths, dimensions and bytes. [New artwork inventory](homepage-artwork.json)

The existing guitarist, six category paintings and supporting artwork remain in the [discovery artwork inventory](discovery-canvas-assets.json). No new artwork is required for the current six categories or five city cards. A future city can use the text-only city card until a corresponding landmark painting is added.

| Files                                                                            | Changes                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/web/src/app/consumer.css`, `living-canvas.css`                             | Tokens, skip focus, natural section heights, campaign grid and beam, collection and city layouts |
| `apps/web/src/components/consumer/discovery.tsx`, `cards.tsx`, `painted-art.tsx` | Actual-data layout, image loading, adaptive event cards and home artwork                         |
| `apps/web/src/components/consumer/living-hero.tsx`, `living-context.tsx`         | Single stage-light interaction and retained preferences                                          |
| `apps/web/src/lib/canvas-themes.ts`, `campaigns.ts`                              | Warm live-music default and lighting colors                                                      |
| `tests/e2e/living-canvas.spec.ts`, `consumer.spec.ts`, `workflows.spec.ts`       | Updated legacy assertions, keyboard and lighting regression coverage                             |
| `scripts/prepare-homepage-art.mjs`, `docs/homepage-artwork.json`                 | Asset preparation and inventory                                                                  |

## Reference review

The recorded Diwali and Christmas app interactions were opened and visually inspected earlier in this project and the reference pages were reopened for this correction. Both use compact navigation and keep themed artwork close to the interaction or promotion it belongs to. Gather uses that placement principle with its own painted stage light and a stable search area. [Blinkit reference index](https://60fps.design/apps/blinkit) · [Diwali recording](https://60fps.design/shots/blinkit-diwali-theme-change-lights-interaction) · [Christmas recording](https://60fps.design/shots/blinkit-christmas-section-animation)

## Verification

Full-page before and after captures, computed styles, network observations and light-state captures are in `.local/verification/homepage-quality/`.

| Viewport    | Before                                                                  | After                                                                  |
| ----------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 390 × 844   | [Mobile](../.local/verification/homepage-quality/before-390.png)        | [Mobile](../.local/verification/homepage-quality/after-390.png)        |
| 768 × 1024  | [Tablet](../.local/verification/homepage-quality/before-768.png)        | [Tablet](../.local/verification/homepage-quality/after-768.png)        |
| 1440 × 900  | [Desktop](../.local/verification/homepage-quality/before-1440.png)      | [Desktop](../.local/verification/homepage-quality/after-1440.png)      |
| 1920 × 1080 | [Wide desktop](../.local/verification/homepage-quality/before-1920.png) | [Wide desktop](../.local/verification/homepage-quality/after-1920.png) |

The final Chromium capture at each width showed all six category images decoded, normal section heights, zero document-level horizontal overflow, zero browser errors and zero failed requests. At 1440 × 900, the campaign measured 276 px and the first event cards began 737 px from the top. At 390 × 844, the campaign measured 207 px and the first cards began at 707 px. The existing Chennai feed returned one free event. Its section and card measured 610 px on desktop. [Single-event capture](../.local/verification/homepage-quality/single-free-event.png)

The banner headings measured 8.86:1 on yellow and 9.07:1 on lavender. Body text measured 6.37:1 and 6.23:1 respectively. Both sets of text meet WCAG AA. The lighting state changed on the projected beam and fixture at desktop and mobile sizes. The focused skip link moved focus to the main content, and the automated login, registration and onboarding accessibility scans reported zero violations at 390 px and 1440 px. [Contrast and layout measurements](../.local/verification/homepage-quality/finishing.json) · [Amber](../.local/verification/homepage-quality/lighting-golden-390.png) · [Cobalt](../.local/verification/homepage-quality/lighting-blue-390.png) · [Magenta](../.local/verification/homepage-quality/lighting-violet-390.png)

The production build and workspace type check passed. Prettier passed on the edited source, inventory, report and test files. This repository has no configured lint command. The API suite passed 12 unit tests and 34 integration tests. The Redis integration test was skipped because a Redis instance was unavailable.

All 17 Chromium scenarios passed across the full run and a focused rerun. The full run passed 15 tests including free booking and ticket download. The seasonal check was interrupted by Chromium's `ERR_NETWORK_IO_SUSPENDED`, and the mobile check still expected the previous hero button label. Both passed when rerun with the mobile assertion updated to the current “Explore events” label. [Full run](../.local/verification/homepage-quality/e2e.log) · [Focused rerun](../.local/verification/homepage-quality/e2e-recheck.log)

## Outstanding setup

The homepage uses the existing local frontend, API and persistent database. Production payment verification, external email delivery, production PostgreSQL and Redis, hosting, TLS, and persistent upload storage still depend on the launch environment and provider accounts. [Launch checklist](launch-checklist.md)
