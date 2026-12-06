import { expect, test, type Page } from '@playwright/test';

import { accessToken } from './auth';
import { openMenu } from './menu';

// Data: packages/db/seed/local.sql (3 situs) + e2e/seed-audit.sql (3 aktivitas).

const noHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

test.describe('Akses (JWT Cloudflare Access)', () => {
  test('tanpa token, token salah aud, atau kedaluwarsa → 403', async ({ request }) => {
    expect((await request.get('/')).status()).toBe(403);
    for (const token of [
      await accessToken({ aud: 'f'.repeat(64) }),
      await accessToken({ exp: '-1m' }),
      'bukan.jwt.valid',
    ]) {
      const res = await request.get('/', { headers: { 'cf-access-jwt-assertion': token } });
      expect(res.status()).toBe(403);
    }
  });

  test('token valid: halaman tampil dengan header aman & tidak di-cache', async ({ request }) => {
    const res = await request.get('/', {
      headers: { 'cf-access-jwt-assertion': await accessToken() },
    });
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h['cache-control']).toBe('no-store');
    expect(h['x-robots-tag']).toBe('noindex, nofollow');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['content-security-policy']).not.toContain('unsafe-inline');
  });
});

test.describe('Dashboard', () => {
  const errors: string[] = [];

  test.beforeEach(async ({ context, page }) => {
    errors.length = 0;
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('semua situs: kartu situs + aktivitas terbaru', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semua situs');
    const cards = page.getByTestId('site-list').locator('> li');
    await expect(cards.filter({ hasText: 'Situs Demo A' })).toContainText('localhost');
    // Tes wizard (new-site.spec) bisa menambah situs lain.
    expect(await cards.count()).toBeGreaterThanOrEqual(3);
    await expect(cards.filter({ hasText: 'Situs Draft' })).toContainText('Draf');
    await openMenu(page);
    await expect(page.getByText('pemilik@example.com', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('activity').locator('> li').first()).toBeVisible();
    // Tes lain bisa menambah aktivitas; daftar lengkap tetap memuat contoh seed + nama situsnya.
    await page.getByRole('link', { name: 'Lihat semua aktivitas' }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(page.getByTestId('activity').locator('> li').first()).toContainText('Situs Demo');
    await noHorizontalScroll(page);
    // Contoh seed situs B tidak terdorong keluar oleh aktivitas tes lain (yang di situs A).
    await page.goto('/sites/demo-b/activity');
    await expect(page.getByTestId('activity')).toContainText('Mengubah pengaturan situs');
  });

  test('pemilih situs → ringkasan & menu situs', async ({ page }) => {
    await page.goto('/');
    await page.locator('.switcher summary').click();
    await page.getByRole('navigation', { name: 'Pilih situs' }).getByText('Situs Demo A').click();
    await expect(page).toHaveURL(/\/sites\/demo-a\/$/);
    await expect(page.getByTestId('current-site')).toHaveText('Situs Demo A');
    await openMenu(page);
    const menu = page.getByRole('navigation', { name: 'Menu Situs Demo A' });
    await expect(menu.getByRole('link', { name: 'Ringkasan' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(menu.getByRole('link', { name: 'Blog' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Media' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('main')).toContainText('blog');
    await noHorizontalScroll(page);

    await openMenu(page);
    await menu.getByRole('link', { name: 'Aktivitas' }).click();
    const activity = page.getByTestId('activity').locator('> li');
    // Tes lain (editor halaman & blog) ikut menambah aktivitas situs A; yang pasti: ada isinya
    // dan aktivitas situs B tidak ikut tampil.
    await expect(activity.first()).toBeVisible();
    await expect(activity.filter({ hasText: 'Mengubah pengaturan situs' })).toHaveCount(0);
    await noHorizontalScroll(page);
  });

  test('situs tanpa aktivitas & slug tak dikenal', async ({ page }) => {
    await page.goto('/sites/demo-draft/activity');
    await expect(page.getByTestId('activity-empty')).toBeVisible();
    const res = await page.goto('/sites/tidak-ada/');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halaman tidak ditemukan');
    // 404 di atas memang disengaja.
    errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('404')));
  });

  test('mode warna: pilihan tersimpan, "Sistem" mengikuti perangkat', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/sites/demo-a/');
    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-theme');

    await page.getByRole('button', { name: 'Gelap' }).click();
    await expect(page).toHaveURL(/\/sites\/demo-a\/$/);
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Gelap' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await bg()).toBe('rgb(14, 21, 20)');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Sistem' }).click();
    await expect(html).not.toHaveAttribute('data-theme');
    expect(await bg()).toBe('rgb(243, 246, 245)');
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await bg()).toBe('rgb(14, 21, 20)');
  });
});

test.describe('Form admin', () => {
  test('POST dari origin lain ditolak; path kembali eksternal diabaikan', async ({ request }) => {
    const headers = { 'cf-access-jwt-assertion': await accessToken() };
    const foreign = await request.post('/theme', {
      headers: { ...headers, origin: 'https://jahat.example' },
      form: { theme: 'dark', return: '/' },
      maxRedirects: 0,
    });
    expect(foreign.status()).toBe(403);

    const res = await request.post('/theme', {
      headers: { ...headers, origin: 'http://localhost:4330' },
      form: { theme: 'dark', return: '//jahat.example/x' },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(303);
    expect(res.headers()['location']).toBe('/');
    expect(res.headers()['set-cookie']).toMatch(/admin_theme=dark;.*HttpOnly/i);
  });
});
