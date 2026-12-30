import { test, expect } from '@playwright/test';
test('public discovery filters experiences and opens an event', async ({ page }) => {
  await page.goto('/events');
  await expect(page.getByRole('heading', { name: 'Discover what’s happening.' })).toBeVisible();
  await page.getByRole('button', { name: 'Networking', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A Little More Human' })).toBeVisible();
  await page.getByRole('heading', { name: 'A Little More Human' }).click();
  await expect(page.getByRole('button', { name: 'Register for free', exact: true })).toBeVisible();
});
test('organization sign-in exposes the authorized workspace and event creation form', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill('owner@gather.local');
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.SEED_OWNER_PASSWORD || process.env.E2E_OWNER_PASSWORD || 'GatherDemo!2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/org\/forma-collective$/);
  await expect(page.getByRole('heading', { name: 'Good to see you, Alex.' })).toBeVisible();
  await page.getByRole('link', { name: 'Create event', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'It starts with an idea.' })).toBeVisible();
  await expect(page.getByLabel('Event name', { exact: true })).toBeVisible();
});
test('protected workspace redirects an anonymous attendee to sign-in', async ({ page }) => {
  await page.goto('/org/forma-collective');
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
});
test('mobile public layout fits the screen and exposes discovery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Make a night of it.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('link', { name: 'Explore events', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Discover what’s happening.' })).toBeVisible();
});

test('operational billing and analytics screens load from authorized APIs', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill('owner@gather.local');
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.E2E_OWNER_PASSWORD || process.env.SEED_OWNER_PASSWORD || 'GatherDemo!2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/org\/forma-collective$/);
  await page.goto('/org/forma-collective/finance');
  await expect(
    page.getByRole('heading', { name: 'Settlements & reconciliation', exact: true }),
  ).toBeVisible();
  await page.goto('/org/forma-collective/analytics');
  await expect(page.getByRole('heading', { name: 'Reporting period', exact: true })).toBeVisible();
  await page.goto('/org/forma-collective/settings');
  await expect(page.getByLabel('Legal business name', { exact: true })).toBeVisible();
});
