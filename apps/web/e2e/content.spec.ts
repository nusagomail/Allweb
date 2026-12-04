import { expect, test } from '@playwright/test';

import { openMenu } from './menu';

// Data: packages/db/seed/content-local.sql (Demo A: blog aktif; Demo B: tanpa blog).
const B = 'http://situs-b.localhost:4329';

test.describe('Halaman dari database', () => {
  test('halaman biasa: judul jadi <h1>, blok tampil, JSON-LD FAQ', async ({ page }) => {
    const res = await page.goto('/tentang');
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle('Tentang kami | Situs Demo A');
    await expect(page.locator('h1')).toHaveText('Tentang kami');
    await expect(page.locator('[data-block="rich_text"] h2')).toHaveText('Nilai kami');
    const types = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.map((el) => (JSON.parse(el.textContent) as { '@type': string })['@type']),
      );
    expect(types.filter((t) => t === 'FAQPage')).toHaveLength(1);

    await openMenu(page);
    await page.getByTestId('lang-switcher').getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/tentang$/);
    await expect(page.locator('h1')).toHaveText('About us');
  });

  for (const path of ['/rahasia', '/nanti', '/home', '/tidak-ada']) {
    test(`${path} → 404 (draf/terjadwal/bukan URL kanonik/tidak ada)`, async ({ page }) => {
      expect((await page.goto(path))?.status()).toBe(404);
      await expect(page.getByTestId('not-found')).toBeVisible();
    });
  }

  test('halaman situs lain tidak bisa dibuka (isolasi tenant)', async ({ page }) => {
    expect((await page.goto(`${B}/tentang`))?.status()).toBe(404);
  });
});

test.describe('Blog', () => {
  test('daftar artikel, paginasi, dan detail', async ({ page }) => {
    await page.goto('/');
    // Menu Demo A: "Blog" punya sub-menu (kategori) → buka dulu.
    await openMenu(page);
    const nav = page.getByTestId('site-nav');
    await nav.locator('summary', { hasText: 'Blog' }).click();
    await nav.getByRole('link', { name: 'Blog', exact: true }).click();
    await expect(page).toHaveURL(/\/blog$/);
    await expect(page.locator('h1')).toHaveText('Blog');
    const cards = page.getByTestId('post-list').locator('article');
    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toContainText('Memulai situs pertama');
    await expect(page.getByText('Halaman 1 dari 2')).toBeVisible();

    await page.getByRole('link', { name: /Berikutnya/ }).click();
    await expect(page).toHaveURL(/\/blog\/page\/2$/);
    await expect(cards).toHaveCount(2);
    await expect(page.getByRole('link', { name: /Sebelumnya/ })).toHaveAttribute('href', '/blog');

    await page.goto('/blog');
    await cards.first().getByRole('link').click();
    await expect(page).toHaveURL(/\/blog\/memulai-situs-pertama$/);
    await expect(page.locator('h1')).toHaveText('Memulai situs pertama');
    await expect(page.getByText('Oleh Sari Wulandari')).toBeVisible();
    await expect(page.locator('.prose h2').first()).toHaveText('Langkah-langkah');
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).find(
      (t) => t.includes('"FAQPage"'),
    );
    expect(JSON.parse(ld ?? '{}')).toMatchObject({ '@type': 'FAQPage' });
  });

  test('kategori & tag', async ({ page }) => {
    await page.goto('/blog/memulai-situs-pertama');
    await page.getByRole('link', { name: 'Tips', exact: true }).click();
    await expect(page).toHaveURL(/\/blog\/category\/tips$/);
    await expect(page.locator('h1')).toHaveText('Kategori: Tips');
    await expect(page.getByTestId('post-list').locator('article')).toHaveCount(6);

    await page.goto('/en/blog/tag/pemula');
    await expect(page.locator('h1')).toHaveText('Tag: Beginner');
    await expect(page.getByTestId('post-list').locator('article')).toHaveCount(2);
  });

  test('pemilih bahasa hanya menampilkan bahasa yang tersedia', async ({ page }) => {
    await page.goto('/blog/hanya-indonesia');
    await expect(page.getByTestId('lang-switcher').getByRole('link')).toHaveCount(0);
    await page.goto('/blog/memulai-situs-pertama');
    await openMenu(page);
    await expect(page.getByTestId('lang-switcher').getByRole('link')).toHaveCount(1);
  });

  for (const path of [
    '/blog/draf',
    '/blog/terjadwal',
    '/en/blog/hanya-indonesia',
    '/blog/page/3',
    '/blog/page/1',
    '/blog/category/tidak-ada',
  ]) {
    test(`${path} → 404`, async ({ page }) => {
      expect((await page.goto(path))?.status()).toBe(404);
    });
  }

  test('situs tanpa modul blog: /blog → 404 dan tanpa link Blog', async ({ page }) => {
    expect((await page.goto(`${B}/blog`))?.status()).toBe(404);
    await expect(page.getByRole('banner').getByRole('link', { name: 'Blog' })).toHaveCount(0);
  });

  test('blok "artikel terbaru" di beranda berisi artikel sungguhan', async ({ page }) => {
    await page.route(/youtube-nocookie\.com/, (route) => route.abort());
    await page.goto('/');
    const list = page.locator('[data-block="post_list"]');
    await expect(list.locator('article')).toHaveCount(3);
    await expect(list.getByRole('link').first()).toHaveAttribute(
      'href',
      '/blog/memulai-situs-pertama',
    );
  });
});

test.describe('Media', () => {
  test('gambar dari R2 dengan header aman; file situs lain ditolak', async ({ page }) => {
    const own = await page.goto('/media/00000000-0000-4000-8000-00000000000a/demo/hero.svg');
    expect(own?.status()).toBe(200);
    const headers = own?.headers() ?? {};
    expect(headers['content-type']).toBe('image/svg+xml');
    expect(headers['content-security-policy']).toContain('sandbox');
    expect(headers['x-content-type-options']).toBe('nosniff');

    expect(
      (await page.goto(`${B}/media/00000000-0000-4000-8000-00000000000a/demo/hero.svg`))?.status(),
    ).toBe(404);
    expect(
      (await page.goto('/media/00000000-0000-4000-8000-00000000000a/../x.svg'))?.status(),
    ).toBe(404);
  });
});
