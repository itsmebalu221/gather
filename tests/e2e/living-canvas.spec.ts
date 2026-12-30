import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { canvasThemes } from '../../apps/web/src/lib/canvas-themes';
import { artworkAssets } from '../../apps/web/src/components/consumer/painted-art';
const output = '.local/verification/discovery-composition';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function ready(page: Page) {
  await expect(page.locator('.illustrated-category')).toHaveCount(6);
  await page.locator('.market-event-card').first().waitFor();
}
test('the integrated hero and scheduled artwork keep discovery accessible', async ({ page }) => {
  test.setTimeout(180000);
  await mkdir(output, { recursive: true });
  const writes: string[] = [],
    assets: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/') && !['GET', 'HEAD'].includes(r.method())) writes.push(r.url());
    if (r.url().includes('/assets/campaigns/discovery/')) assets.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await ready(page);
  const sections = await page
    .locator('.canvas-discovery-content > section')
    .evaluateAll((sections) =>
      sections.map((section) => getComputedStyle(section).contentVisibility),
    );
  expect(sections.every((visibility) => visibility === 'visible')).toBe(true);
  const categoryImages = page.locator('.illustrated-category img');
  await expect(categoryImages).toHaveCount(6);
  await expect
    .poll(() =>
      categoryImages.evaluateAll((images) =>
        images.every(
          (image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  await expect(
    page.getByRole('heading', { name: 'Make a night of it.', exact: true }),
  ).toBeVisible();
  expect([...new Set(assets.map((url) => url.split('/discovery/')[1].split('/')[0]))]).toEqual([
    'music',
  ]);
  const events = await page.locator('.market-event-card .market-card-info').allTextContents(),
    results: any[] = [];
  const scenes = [
    ['live-concert', 'evergreen'],
    ['color-carnival', 'new-year'],
    ['festival-of-lights', 'diwali'],
    ['winter-celebration', 'christmas'],
  ] as const;
  let campaignTheme = 'evergreen';
  await page.route('**/api/v1/discovery-config', (route) =>
    route.fulfill({
      json: {
        data: {
          campaign:
            campaignTheme === 'evergreen'
              ? null
              : {
                  id: 'hero-review',
                  name: 'Seasonal events',
                  theme: campaignTheme,
                  title: 'Make time for a good plan.',
                  description: 'Discover an event near you.',
                  ctaLabel: 'Explore events',
                  ctaHref: '/events',
                  startsAt: '2020-01-01T00:00:00Z',
                  endsAt: '2099-01-01T00:00:00Z',
                  enabled: true,
                  animation: false,
                  priority: 0,
                },
        },
      },
    }),
  );
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const [id, theme] of scenes) {
      campaignTheme = theme;
      await page.goto('/');
      await ready(page);
      await expect(page.locator('.canvas-host')).toHaveAttribute('data-vibe', id);
      await expect(page.locator('.living-hero').locator('button, select, input')).toHaveCount(0);
      const img = page.locator('.living-hero-art img');
      await expect(img).toHaveAttribute('src', canvasThemes[id].hero);
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true);
      const fit = await img.evaluate((el: HTMLImageElement) => {
        const image = el.getBoundingClientRect();
        return {
          fit: getComputedStyle(el).objectFit,
          ratio: image.width / image.height,
          natural: el.naturalWidth / el.naturalHeight,
        };
      });
      if (id === 'live-concert') {
        expect(fit.fit).toBe('cover');
        const masthead = page.locator('.consumer-masthead');
        const backdrop = masthead.locator('.living-hero-art');
        const mastheadBounds = (await masthead.boundingBox())!;
        const backdropBounds = (await backdrop.boundingBox())!;
        expect(backdropBounds.y).toBe(mastheadBounds.y);
        expect(backdropBounds.height).toBe(mastheadBounds.height);
        expect(backdropBounds.x + backdropBounds.width).toBe(width);
        expect(mastheadBounds.height).toBeGreaterThan(400);
        for (const selector of ['.consumer-header', '.consumer-subnav']) {
          await expect(masthead.locator(selector)).toHaveCSS(
            'background-color',
            'rgba(0, 0, 0, 0)',
          );
        }
      } else {
        expect(fit.fit).toBe('contain');
        expect(Math.abs(fit.ratio - fit.natural)).toBeLessThan(0.02);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: `${output}/${id}-${width}.png`, animations: 'disabled' });
      const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
      results.push({ id, width, violations: axe.violations });
      expect(await page.locator('.market-event-card .market-card-info').allTextContents()).toEqual(
        events,
      );
    }
  }
  await writeFile(`${output}/accessibility.json`, JSON.stringify(results, null, 2));
  expect(
    results.flatMap((r) =>
      r.violations.map((v: any) => ({
        theme: r.id,
        width: r.width,
        id: v.id,
        targets: v.nodes.map((n: any) => n.target),
      })),
    ),
  ).toEqual([]);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
  await expect(
    page.locator('.decorative-canopy,.fairy-lamp,.painted-light,.hero-interactive-object'),
  ).toHaveCount(0);
});

test('homepage collections scroll, filter and reset when a city is chosen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await ready(page);
  const program = page.getByRole('region', { name: 'Upcoming events' });
  const rail = program.locator('.event-rail');
  const previous = program.getByRole('button', { name: 'Previous events' });
  await expect(previous).toBeDisabled();
  await program.getByRole('button', { name: 'Next events' }).click();
  await expect(previous).toBeEnabled();
  await expect.poll(() => rail.evaluate((row) => row.scrollLeft)).toBeGreaterThan(0);

  const free = program.getByRole('button', { name: 'Free', exact: true });
  await free.click();
  await expect(free).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => rail.evaluate((row) => row.scrollLeft)).toBe(0);
  const prices = await rail.locator('.market-price strong').allTextContents();
  expect(prices.length).toBeGreaterThan(0);
  expect(prices.every((price) => price === 'Free')).toBe(true);

  await page.locator('.city-discovery').getByRole('button', { name: /Mumbai/ }).click();
  const local = page.getByRole('region', { name: 'Events in Mumbai' });
  await expect(local.getByRole('heading', { name: 'Events in Mumbai' })).toBeInViewport();
  await expect(local.locator('.event-location').first()).toContainText('Mumbai');
  await expect(local.getByRole('link', { name: 'View all events' })).toHaveAttribute(
    'href',
    '/events?location=Mumbai',
  );
});

test('skip link and hero CTA support keyboard and reduced motion', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const skip = page.getByRole('link', { name: 'Skip to content', exact: true });
  expect(await skip.evaluate((el) => getComputedStyle(el).clipPath)).toBe('inset(50%)');
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  expect(await skip.evaluate((el) => getComputedStyle(el).clipPath)).toBe('none');
  await page.keyboard.press('Enter');
  await expect(page.locator('#content-start')).toBeFocused();
  expect(await skip.evaluate((el) => getComputedStyle(el).clipPath)).toBe('inset(50%)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.canvas-host')).toHaveAttribute('data-still', 'true');
  await expect(page.locator('.canvas-host')).toHaveAttribute('data-motion', 'paused');
  const cta = page.getByRole('link', { name: 'Explore events', exact: true });
  await cta.press('Enter');
  await expect(page).toHaveURL(/\/events$/);
});

test('animated search pauses for input, hidden pages and an offscreen campaign', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  await ready(page);
  const root = page.locator('.canvas-host'),
    placeholder = page.locator('.animated-search-placeholder>span');
  const first = await placeholder.textContent();
  await page.clock.fastForward(4000);
  await expect(placeholder).not.toHaveText(first!);
  const search = page.getByRole('combobox', { name: 'Search events, interests or venues' });
  await search.fill('Workshop');
  await expect(page.locator('.animated-search-placeholder')).toBeHidden();
  await page.clock.fastForward(4000);
  await expect(search).toHaveValue('Workshop');
  await search.press('Escape');
  await search.fill('');
  await search.blur();
  await page.locator('.consumer-footer').scrollIntoViewIfNeeded();
  await expect(root).toHaveAttribute('data-motion', 'paused');
  await page.locator('.living-hero').scrollIntoViewIfNeeded();
  await expect(root).toHaveAttribute('data-motion', 'playing');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(root).toHaveAttribute('data-motion', 'paused');
});

test('scheduled campaign keeps its scope and controls animation permission', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'gather:canvas:v3:winter-fixture',
      JSON.stringify({ vibe: 'live-concert' }),
    ),
  );
  await page.route('**/api/v1/discovery-config', (route) =>
    route.fulfill({
      json: {
        data: {
          campaign: {
            id: 'winter-fixture',
            name: 'Winter',
            theme: 'christmas',
            title: 'Make time for a good plan.',
            description: 'A seasonal plan.',
            ctaLabel: 'Explore events',
            ctaHref: '/events',
            startsAt: '2020-01-01T00:00:00Z',
            endsAt: '2099-01-01T00:00:00Z',
            enabled: true,
            animation: false,
            priority: 0,
          },
        },
      },
    }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Make time for a good plan.' })).toBeVisible();
  await expect(page.locator('.canvas-host')).toHaveAttribute('data-vibe', 'winter-celebration');
  await expect(page.locator('.canvas-host')).toHaveAttribute('data-still', 'true');
  await expect(page.locator('.living-hero').locator('button, select, input')).toHaveCount(0);
});

test('active artwork inventory and all public image holders load', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const inventory = JSON.parse(await readFile('docs/discovery-canvas-assets.json', 'utf8'));
  for (const asset of inventory) {
    expect((await stat(asset.path)).size).toBeGreaterThan(0);
    expect(asset.generated).toBe(true);
    for (const variant of asset.derivatives) {
      expect((await stat(variant.path)).size).toBeGreaterThan(0);
    }
  }
  const homepageArtwork = JSON.parse(await readFile('docs/homepage-artwork.json', 'utf8'));
  expect(homepageArtwork).toHaveLength(7);
  for (const asset of homepageArtwork) expect((await stat(asset.path)).size).toBeGreaterThan(0);
  const documentedPaths = new Set([...inventory, ...homepageArtwork].map((asset) => asset.path));
  for (const src of new Set(Object.values(artworkAssets))) {
    expect(documentedPaths.has(`apps/web/public${src}`)).toBe(true);
  }
  const failures: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/assets/') && r.status() >= 400) failures.push(r.url());
  });
  for (const route of [
    '/',
    '/events',
    '/events/a-little-more-human',
    '/saved',
    '/login',
    '/register',
  ]) {
    await page.goto(route);
    await page.locator('main').waitFor();
    if (route === '/') await ready(page);
    for (const img of await page.locator('img[src^="/assets/"]').all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true);
    }
  }
  expect(failures).toEqual([]);
});
