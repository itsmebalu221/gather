import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import QRCode from 'qrcode';
import { themePresets } from '../../apps/web/src/lib/campaigns';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const output = '.local/verification/consumer';
// Full-page exports must paint sections normally deferred outside the viewport.
const captureStyle =
  '.market-collection,.city-discovery,.host-invitation{content-visibility:visible!important;contain-intrinsic-size:none!important}';
async function login(page: Page, email = 'owner@gather.local') {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.E2E_OWNER_PASSWORD || process.env.SEED_OWNER_PASSWORD || 'GatherDemo!2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
test('category stories export only public event details in portrait format', async ({ page }) => {
  test.setTimeout(180_000);
  const designs = [
    ['arts-culture', 'headliner'],
    ['workshops', 'keepsake'],
    ['webinars', 'afterglow'],
    ['networking', 'backstage'],
    ['community', 'scrapbook'],
    ['conferences', 'daylight'],
  ];
  const tickets = await Promise.all(
    Array.from({ length: 16 }, async (_, i) => {
      const [slug] = designs[i % designs.length];
      return {
        id: 'ticket-' + i,
        status: i === 14 ? 'CANCELLED' : i === 15 ? 'CHECKED_IN' : 'VALID',
        qrCode: await QRCode.toDataURL('private-code-' + i),
        registration: {
          status: 'CONFIRMED',
          attendee: { name: 'Private guest ' + i },
          booking: {
            reference: 'REF-' + i,
            status: 'CONFIRMED',
            ticketType: { name: 'Tier ' + i },
          },
          event: {
            id: slug,
            slug,
            title: 'An Evening Together',
            category: { slug, name: slug },
            status: 'REGISTRATION_OPEN',
            visibility: i === 12 ? 'PRIVATE' : i === 13 ? 'UNLISTED' : 'PUBLIC',
            startAt: '2035-04-11T13:00:00Z',
            endAt: '2035-04-11T15:00:00Z',
            timezone: 'Asia/Kolkata',
            coverImage: '/assets/demo-events/courtyard.webp',
            venue: {
              name: 'The Courtyard',
              city: 'Bengaluru',
              mode: slug === 'webinars' ? 'ONLINE' : 'PHYSICAL',
              meetingUrl: 'https://example.com/private/' + i,
            },
          },
        },
      };
    }),
  );
  await login(page);
  await page.route('**/api/v1/me/tickets', (route) => route.fulfill({ json: { data: tickets } }));
  await page.goto('/app/tickets');
  const rows = page.getByRole('article', { name: /Private guest/ });
  await expect(rows).toHaveCount(tickets.length);
  const dialog = page.getByRole('dialog', { name: 'Share your story' });
  const hashes: string[] = [];
  for (let i = 0; i < 12; i++) {
    const row = rows.nth(i);
    await expect(row.locator('[data-design]')).toHaveAttribute('data-design', designs[i % 6][1]);
    await row.getByRole('button', { name: 'Share story' }).click();
    await expect(dialog).not.toContainText(/Private guest|REF-|Tier |example\.com/);
    const options = dialog.getByRole('radio');
    await expect(options).toHaveCount(4);
    await expect(options.first()).toBeChecked();
    for (const name of [designs[i % 6][1], 'Cover', 'Postcard', 'Orbit']) {
      const option = dialog.getByRole('radio', { name: new RegExp('^' + name + '$', 'i') });
      if (!(await option.isChecked())) await option.click();
      await expect(option).toBeChecked();
      const preview = dialog.getByRole('img', { name: new RegExp('^' + name + ' story', 'i') });
      await expect(preview).toHaveJSProperty('naturalWidth', 1080);
      await expect(preview).toHaveJSProperty('naturalHeight', 1920);
      const save = dialog.getByRole('link', { name: 'Save story' });
      await expect(save).toHaveAttribute('href', (await preview.getAttribute('src'))!);
      const downloading = page.waitForEvent('download');
      await save.click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe('gather-story.png');
      hashes.push(
        createHash('sha256')
          .update(await readFile(await download.path()))
          .digest('hex'),
      );
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  // A second guest with different codes, references, tiers and meeting links gets identical PNGs.
  expect(new Set(hashes.slice(0, 24)).size).toBe(24);
  expect(hashes.slice(24)).toEqual(hashes.slice(0, 24));
  for (const i of [12, 13, 14])
    await expect(rows.nth(i).getByRole('button', { name: 'Share story' })).toHaveCount(0);
  await expect(rows.nth(15).getByRole('button', { name: /QR/ })).toHaveCount(0);
});
test('account navigation and session controls work on a phone', async ({ page }) => {
  await login(page);
  await page.goto('/');
  const account = page.getByRole('button', { name: /Your account$/ });
  await account.click();
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  const sessions = Array.from({ length: 4 }, (_, i) => ({
    id: 'device-' + i,
    current: i === 3,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0',
    createdAt: new Date(Date.now() - i * 60000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  }));
  await page.route('**/api/v1/me/sessions', (route) => route.fulfill({ json: { data: sessions } }));
  let revoked = false;
  await page.route('**/api/v1/me/sessions/*', (route) => {
    revoked = true;
    return route.abort();
  });
  await account.click();
  await page.getByRole('link', { name: 'Account settings' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const list = page.locator('.session-list li');
  await expect(list).toHaveCount(3);
  await expect(list.first()).toContainText('This session');
  await expect(list.first()).toContainText('Chrome on Windows');
  await page.getByRole('button', { name: /Show more sessions/ }).click();
  await expect(list).toHaveCount(4);
  await page.getByRole('button', { name: 'Sign out this session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign out of this device?' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(revoked).toBe(false);
  await page.getByLabel('Account section').selectOption('/app/profile');
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
});
test('recent searches keep the online format without a city restriction', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('gather:city', 'Online');
    localStorage.setItem('gather:searches', JSON.stringify(['Design']));
  });
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Search events, interests or venues' }).click();
  await page.getByRole('option').filter({ hasText: 'Recent search' }).first().click();
  await expect(page).toHaveURL(/q=Design&mode=ONLINE/);
  await expect(page.getByLabel('Filter by location')).toHaveValue('');
  await expect(page.getByLabel('Filter by format')).toHaveValue('ONLINE');
});
test('search keyboard, manual location, filters and account-backed saved events', async ({
  page,
}) => {
  await login(page);
  await page.goto('/');
  const search = page.getByRole('combobox', { name: 'Search events, interests or venues' });
  await search.fill('A Little More Human');
  await expect(
    page.getByRole('button', { name: /See all results for.*A Little More Human/ }),
  ).toBeVisible();
  const option = page.getByRole('option').filter({ hasText: 'A Little More Human' });
  await expect(option).toBeVisible();
  await search.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/events\/a-little-more-human/);
  await expect(
    page.getByRole('heading', { name: 'A Little More Human', exact: true, level: 1 }),
  ).toBeVisible();
  const save = page.getByRole('button', { name: 'Save A Little More Human', exact: true }).first();
  await save.click();
  try {
    await expect(
      page.getByRole('button', { name: 'Unsave A Little More Human', exact: true }).first(),
    ).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/saved');
    await expect(
      page.getByRole('heading', { name: 'A Little More Human', exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'A Little More Human', exact: true }),
    ).toBeVisible();
  } finally {
    const unsave = page
      .getByRole('button', { name: 'Unsave A Little More Human', exact: true })
      .first();
    if (await unsave.isVisible()) await unsave.click();
  }
  await page.getByRole('button', { name: /Choose location/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Bengaluru/ }).click();
  await page.goto('/events?price=free&mode=PHYSICAL&location=Bengaluru');
  await expect(page.getByRole('heading', { name: 'Discover what’s happening.' })).toBeVisible();
  await expect(page.getByLabel('Filter by price')).toHaveValue('free');
  await page.reload();
  await expect(page.getByLabel('Filter by format')).toHaveValue('PHYSICAL');
  await page.getByLabel('Maximum ticket price').fill('100');
  await page.getByLabel('Maximum ticket price').blur();
  await expect(page).toHaveURL(/maxPrice=100/);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByLabel('Maximum ticket price')).toHaveValue('');
  await page.getByLabel('Filter by location').fill('');
  await expect(page.getByLabel('Filter by location')).toHaveValue('');
});
test('responsive marketplace screenshots and accessibility at requested widths', async ({
  page,
}) => {
  test.setTimeout(240000);
  await mkdir(output, { recursive: true });
  const results: any[] = [];
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    for (const [name, url, heading] of [
      ['home', '/', 'Make a night of it.'],
      ['discovery', '/events', 'Discover what’s happening.'],
      ['event', '/events/a-little-more-human', 'A Little More Human'],
    ]) {
      await page.goto(url);
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await page.locator('.event-skeleton').first().waitFor({ state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      const bounds = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(bounds.scrollWidth, `${name} at ${width}px`).toBeLessThanOrEqual(bounds.width);
      await page.screenshot({
        path: `${output}/${name}-${width}.png`,
        fullPage: true,
        style: captureStyle,
        animations: 'disabled',
      });
      if (width === 390 || width === 1440) {
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        results.push({ name, width, violations: axe.violations });
      }
    }
  }
  await writeFile(`${output}/accessibility.json`, JSON.stringify(results, null, 2));
  expect(
    results.flatMap((r) =>
      r.violations.map((v: any) => ({
        page: r.name,
        width: r.width,
        id: v.id,
        targets: v.nodes.map((n: any) => n.target),
      })),
    ),
  ).toEqual([]);
});
test('attendee and admin screens remain accessible and calm', async ({ page }) => {
  test.setTimeout(120000);
  await mkdir(output, { recursive: true });
  await login(page);
  const results: any[] = [];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, url] of [
      ['account', '/app'],
      ['tickets', '/app/tickets'],
      ['profile', '/app/profile'],
      ['saved', '/saved'],
    ]) {
      await page.goto(url);
      await expect(page.locator('.consumer-account-content, .saved-main').first()).toBeVisible();
      await expect(page.locator('main').first()).toBeVisible();
      await page.screenshot({
        path: `${output}/${name}-${width}.png`,
        fullPage: true,
        style: captureStyle,
        animations: 'disabled',
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${name} ${width}`,
      ).toBe(true);
      results.push({
        name,
        width,
        violations: (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      });
    }
  }
  await page.context().clearCookies();
  await login(page, 'admin@gather.local');
  await page.goto('/admin/settings');
  await expect(
    page.getByRole('heading', { name: 'Discovery campaigns', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `output/admin-settings-1440.png`.replace('output', output),
    fullPage: true,
    style: captureStyle,
  });
  results.push({
    name: 'admin',
    width: 1440,
    violations: (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  });
  await writeFile(`${output}/account-accessibility.json`, JSON.stringify(results, null, 2));
  expect(
    results.flatMap((r) =>
      r.violations.map((v: any) => ({
        page: r.name,
        width: r.width,
        id: v.id,
        targets: v.nodes.map((n: any) => n.target),
      })),
    ),
  ).toEqual([]);
});

test('all seasonal presets render accessibly and expiry restores the colorful default', async ({
  page,
}) => {
  test.setTimeout(120000);
  await mkdir(output, { recursive: true });
  let theme = 'new-year',
    expired = false;
  await page.route('**/api/v1/discovery-config', (route) =>
    route.fulfill({
      json: {
        data: {
          campaign: {
            id: 'visual-fixture',
            name: 'Seasonal inspiration',
            theme,
            title: 'Make time for a good plan.',
            description: 'Find an experience worth showing up for.',
            ctaLabel: 'Explore events',
            ctaHref: '/events',
            startsAt: '2020-01-01T00:00:00Z',
            endsAt: expired ? '2020-01-02T00:00:00Z' : '2099-01-01T00:00:00Z',
            enabled: true,
            animation: true,
            priority: 0,
          },
        },
      },
    }),
  );
  const results: any[] = [];
  for (const key of Object.keys(themePresets)) {
    theme = key;
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Make time for a good plan.', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.event-skeleton')).toHaveCount(0);
    results.push({
      theme,
      violations: (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    });
    await page.screenshot({ path: `${output}/theme-${theme}.png`, animations: 'disabled' });
  }
  expired = true;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Make a night of it.' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    await page
      .locator('.scene-painting')
      .first()
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe('none');
  await writeFile(`${output}/campaign-accessibility.json`, JSON.stringify(results, null, 2));
  expect(
    results.flatMap((r) =>
      r.violations.map((v: any) => ({
        theme: r.theme,
        id: v.id,
        targets: v.nodes.map((n: any) => n.target),
      })),
    ),
  ).toEqual([]);
});
