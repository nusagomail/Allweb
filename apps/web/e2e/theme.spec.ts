import { expect, test, type Page } from '@playwright/test';

import { openMenu } from './menu';

// Warna latar tema _base (lihat themes/_base/theme.config.ts).
const LIGHT_BG = 'rgb(255, 255, 255)';
const DARK_BG = 'rgb(16, 17, 20)';

const bodyBg = (page: Page) =>
  page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);

test.describe('Mode warna (ADR 0002)', () => {
  test('mengikuti preferensi sistem, bahkan tanpa JavaScript', async ({ browser }) => {
    for (const [colorScheme, bg] of [
      ['light', LIGHT_BG],
      ['dark', DARK_BG],
    ] as const) {
      const context = await browser.newContext({ colorScheme, javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto('/');
      expect(await bodyBg(page)).toBe(bg);
      await context.close();
    }
  });

  test('cookie dipasang sebelum paint: data-theme sudah ada di HTML awal', async ({
    page,
    context,
    baseURL,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await context.addCookies([{ name: 'theme', value: 'dark', url: baseURL ?? '' }]);
    // Ambil warna di event DOMContentLoaded pertama, sebelum island terhidrasi.
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        (window as unknown as { __bg: string }).__bg = getComputedStyle(
          document.body,
        ).backgroundColor;
      });
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => (window as unknown as { __bg: string }).__bg)).toBe(DARK_BG);
  });

  test('tombol pilihan tersimpan setelah reload, dan "Sistem" menghapusnya', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await openMenu(page);
    const toggle = page.getByTestId('theme-toggle');
    const dark = toggle.getByRole('button', { name: 'Gelap' });
    await expect(toggle.getByRole('button', { name: 'Sistem' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Tunggu hidrasi (client:idle) lewat klik berulang.
    await expect(async () => {
      await dark.click();
      await expect(dark).toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    }).toPass();
    expect(await bodyBg(page)).toBe(DARK_BG);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await bodyBg(page)).toBe(DARK_BG);
    await openMenu(page);
    await expect(async () => {
      await expect(dark).toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    }).toPass();

    await toggle.getByRole('button', { name: 'Sistem' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await page.reload();
    expect(await bodyBg(page)).toBe(LIGHT_BG);
  });

  test('label tombol mengikuti bahasa situs', async ({ page }) => {
    await page.goto('http://situs-b.localhost:4329/');
    await openMenu(page);
    await expect(
      page.getByTestId('theme-toggle').getByRole('button', { name: 'Dark' }),
    ).toBeVisible();
  });
});
