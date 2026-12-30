import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const origin = process.env.PRODUCTION_SMOKE_ORIGIN || 'http://localhost:3001';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
let errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await mkdir('.local/verification', { recursive: true });
let checked = [];
try {
  for (const route of ['/', '/events', '/pricing', '/about', '/contact']) {
    const r = await page.goto(origin + route);
    if (!r?.ok()) throw new Error('Production page failed: ' + route);
    await page.waitForLoadState('networkidle');
    const csp = r.headers()['content-security-policy'] || '';
    if (
      !csp.includes("script-src 'self' 'nonce-") ||
      csp.includes('unsafe-eval') ||
      csp.match(/script-src[^;]*unsafe-inline/)
    )
      throw new Error('Weak script CSP');
    if (!(await page.locator('script[nonce]').count())) throw new Error('Missing script nonce');
    checked.push(route);
  }
  await page.goto(origin + '/');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: '.local/verification/production-home.png', fullPage: true });
  for (const path of ['/sitemap.xml', '/sitemaps/0.xml', '/sitemaps/1.xml']) {
    const r = await page.request.get(origin + path);
    if (!r.ok() || !(await r.text()).startsWith('<?xml')) throw new Error('Sitemap failed');
  }
  if (errors.length) throw new Error(errors.join('\n'));
  const result = {
    pages: checked,
    scriptCsp: 'nonce required; no unsafe-inline or unsafe-eval',
    browserErrors: errors.length,
    sitemaps: 3,
  };
  console.log(JSON.stringify(result));
  await writeFile('.local/verification/production-smoke.json', JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
