import { expect, test } from '@playwright/test';

import { openMenu } from './menu';

// Demo B memakai tema Samudra (seed lokal); Demo A tetap _base. BLUEPRINT §14 Fase 1:
// dua situs, dua desain berbeda dari satu Worker.
const B = 'http://situs-b.localhost:4329/';

const bg = (el: Element) => getComputedStyle(el).backgroundColor;

test.describe('Tema Samudra', () => {
  test('Demo B memakai Samudra, Demo A tetap Dasar', async ({ page }) => {
    await page.goto(B);
    await expect(page.locator('html')).toHaveClass(/\bt-samudra\b/);
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/\bt-samudra\b/);
  });

  for (const [scheme, pageBg, bandBg] of [
    ['light', 'rgb(242, 246, 245)', 'rgb(13, 43, 49)'],
    ['dark', 'rgb(6, 27, 32)', 'rgb(17, 65, 76)'],
  ] as const) {
    test(`warna halaman & pita (${scheme})`, async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(B);
      expect(await page.locator('body').evaluate(bg)).toBe(pageBg);
      expect(await page.locator('header .sm-band').evaluate(bg)).toBe(bandBg);
      await context.close();
    });
  }

  test('hero pertama menyatu dengan header: h1 serif, ombak header disembunyikan', async ({
    page,
  }) => {
    await page.goto(B);
    const hero = page.locator('[data-block="hero"]');
    await expect(hero.locator('h1')).toBeVisible();
    await expect(page.locator('.sm-header-wave')).toBeHidden();
    const font = await hero.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(font).toContain('Palatino');
    // Pita hero selebar layar, tanpa scroll horizontal.
    const { heroWidth, viewport, scroll } = await page.evaluate(() => ({
      heroWidth: document.querySelector('[data-block="hero"]')?.getBoundingClientRect().width,
      viewport: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(Math.round(heroWidth ?? 0)).toBe(viewport);
    expect(scroll).toBe(viewport);
  });

  test('tombol mode warna & pilihan bahasa tetap berfungsi', async ({ page }) => {
    await page.goto(B);
    await openMenu(page);
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
    await page.getByTestId('lang-switcher').getByRole('link').first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('html')).toHaveClass(/\bt-samudra\b/);
  });
});
