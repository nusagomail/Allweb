import { expect, test } from '@playwright/test';

import { openMenu } from './menu';

test.describe('Halaman utama', () => {
  test('tampil, island bisa diklik, tanpa error & tanpa scroll horizontal', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      // 404/500 dicatat lewat 'response' di bawah, lengkap dengan URL-nya.
      if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) {
        errors.push(msg.text());
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`${String(res.status())} ${res.url()}`);
    });

    // Pihak ketiga (iframe YouTube, widget Turnstile) tidak diuji di sini.
    await page.route(/youtube-nocookie\.com|challenges\.cloudflare\.com/, (route) => route.abort());
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);

    await expect(page).toHaveTitle('Situs Demo A');
    await expect(page.getByTestId('site-name')).toHaveText('Situs Demo A');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');

    // Island Svelte (tombol mode warna) terhidrasi dan merespons interaksi.
    await openMenu(page);
    const dark = page.getByTestId('theme-toggle').getByRole('button', { name: 'Gelap' });
    await expect(async () => {
      await dark.click();
      await expect(dark).toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    }).toPass();

    // Layout tidak melebar melebihi layar (penting di HP).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    expect(errors).toEqual([]);
  });
});
