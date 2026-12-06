import { expect, test, type Page } from '@playwright/test';

import { INDUSTRY_SITES } from '../../../packages/db/seed/industry';
import baja from '../../../themes/baja/theme.config';
import kode from '../../../themes/kode/theme.config';
import torsi from '../../../themes/torsi/theme.config';
import { openMenu } from './menu';

// Situs bisnis Multi… (ADR 0042), satu per tema industri. Data: packages/db/seed/industry-local.sql
// (hostname `<alias>.localhost`).
const CONFIGS = { baja, kode, torsi } as const;

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${String(n >> 16)}, ${String((n >> 8) & 255)}, ${String(n & 255)})`;
};

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) {
      errors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`${String(res.status())} ${res.url()}`);
  });
  return errors;
}

for (const site of INDUSTRY_SITES) {
  const url = `http://${site.alias}.localhost:4329/`;
  const config = CONFIGS[site.theme as keyof typeof CONFIGS];

  test.describe(`Situs ${site.name} (tema ${site.theme})`, () => {
    test('beranda tampil dengan tema, tanpa error & tanpa scroll horizontal', async ({ page }) => {
      const errors = collectErrors(page);
      await page.route(/challenges\.cloudflare\.com/, (route) => route.abort());
      const res = await page.goto(url);
      expect(res?.status()).toBe(200);
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\bt-${site.theme}\\b`));
      await expect(page.getByTestId('site-name')).toHaveText(site.name);
      await expect(page.locator('h1')).toHaveText(site.home.id.hero.heading);
      for (const id of ['layanan', 'faq', 'ajakan', 'kontak']) {
        await expect(page.locator(`#${id}`)).toBeAttached();
      }
      const { scroll, viewport } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));
      expect(scroll).toBe(viewport);
      expect(errors).toEqual([]);
    });

    for (const scheme of ['light', 'dark'] as const) {
      test(`warna latar tema (${scheme})`, async ({ browser }) => {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        await page.goto(url);
        const bg = await page
          .locator('body')
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(bg).toBe(rgb(config.colors[scheme].bg));
        await context.close();
      });
    }

    test('menu header mengarah ke bagian halaman; versi Inggris tersedia', async ({ page }) => {
      await page.goto(url);
      await openMenu(page);
      const nav = page.getByTestId('site-nav');
      await expect(nav.getByRole('link')).toHaveCount(site.home.id.nav.length);
      await nav.getByRole('link', { name: site.home.id.nav[0]?.[0] ?? '' }).click();
      await expect(page).toHaveURL(/#layanan$/);
      await page.goto(`${url}en/`);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('h1')).toHaveText(site.home.en.hero.heading);
    });
  });
}
