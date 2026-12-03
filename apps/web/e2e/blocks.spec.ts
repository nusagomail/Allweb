import { expect, test } from '@playwright/test';

const BLOCK_TYPES = [
  'hero',
  'rich_text',
  'image',
  'gallery',
  'features',
  'cta',
  'testimonials',
  'faq',
  'contact_form',
  'post_list',
  'stats',
  'logo_cloud',
  'embed',
];

test.describe('Blok inti di tema _base (beranda contoh)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/youtube-nocookie\.com/, (route) => route.abort());
    await page.goto('/');
  });

  test('semua 13 tipe blok tampil, satu <h1>', async ({ page }) => {
    for (const type of BLOCK_TYPES) {
      await expect(page.locator(`[data-block="${type}"]`)).toHaveCount(1);
    }
    await expect(page.locator('h1')).toHaveCount(1);
  });

  test('semua gambar punya atribut alt, ukuran, dan berhasil dimuat', async ({ page }) => {
    const images = page.locator('main img');
    expect(await images.count()).toBeGreaterThan(5);
    for (const img of await images.all()) {
      await expect(img).toHaveAttribute('alt');
      await expect(img).toHaveAttribute('width', /\d+/);
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true);
    }
  });

  test('FAQ bisa dibuka tanpa JavaScript-island dan menghasilkan JSON-LD FAQPage', async ({
    page,
  }) => {
    const first = page.locator('[data-block="faq"] details').first();
    await first.locator('summary').click();
    await expect(first).toHaveAttribute('open', '');

    const raw = (await page.locator('script[type="application/ld+json"]').allTextContents()).find(
      (t) => t.includes('"FAQPage"'),
    );
    const ld = JSON.parse(raw ?? '{}') as { '@type': string; mainEntity: unknown[] };
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(2);
  });

  test('form kontak berlabel lengkap', async ({ page }) => {
    const form = page.locator('[data-block="contact_form"] form');
    await expect(form.getByLabel('Nama')).toHaveAttribute('required', '');
    await expect(form.getByLabel('Email')).toHaveAttribute('type', 'email');
    await expect(form.getByLabel('Pesan')).toBeVisible();
    await expect(form.getByRole('button', { name: 'Kirim pesan' })).toBeVisible();
  });

  test('embed memakai domain yang diizinkan dengan judul & lazy load', async ({ page }) => {
    const iframe = page.locator('[data-block="embed"] iframe');
    await expect(iframe).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
    await expect(iframe).toHaveAttribute('title', /.+/);
    await expect(iframe).toHaveAttribute('loading', 'lazy');
  });

  test('tautan tombol hero menuju anchor yang ada', async ({ page }) => {
    await page.locator('[data-block="hero"] a', { hasText: 'Mulai sekarang' }).click();
    await expect(page).toHaveURL(/#kontak$/);
    await expect(page.locator('#kontak')).toBeInViewport();
  });
});
