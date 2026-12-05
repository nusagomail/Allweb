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
  'video',
  'animated_section',
  'tool',
];

test.describe('Blok inti di tema _base (beranda contoh)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/youtube-nocookie\.com/, (route) => route.abort());
    await page.goto('/');
  });

  test('semua tipe blok tampil, satu <h1>', async ({ page }) => {
    for (const type of BLOCK_TYPES) {
      await expect(page.locator(`[data-block="${type}"]`)).toHaveCount(1);
    }
    await expect(page.locator('h1')).toHaveCount(1);
  });

  test('semua gambar punya atribut alt, ukuran, dan berhasil dimuat', async ({ page }) => {
    // Gambar besar galeri (popover tertutup) tidak tampil & belum dimuat: dilewati.
    const images = page.locator('main img:visible');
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

  test('galeri: keterangan, tampilan besar tanpa JS-island, Esc menutup', async ({ page }) => {
    const gallery = page.locator('[data-block="gallery"]');
    await expect(gallery.locator('figcaption').first()).toHaveText('Biru laut');
    const zoom = gallery.getByRole('button', { name: 'Perbesar gambar 1 dari 3' });
    await zoom.click();
    const dialog = page.getByRole('dialog', { name: 'Gambar 1 dari 3' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Biru laut');
    const big = dialog.locator('img');
    await expect
      .poll(() => big.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await zoom.click();
    await dialog.getByRole('button', { name: 'Tutup tampilan besar' }).click();
    await expect(dialog).toBeHidden();
  });

  test('video dari R2: kontrol, sampul, Range 206, JSON-LD VideoObject', async ({
    page,
    request,
  }) => {
    const video = page.locator('[data-block="video"] video');
    await expect(video).toHaveAttribute('controls', '');
    await expect(video).toHaveAttribute('poster', /\/media\/.+hero\.svg$/);
    await expect(video).toHaveAttribute('preload', 'none');
    const src = (await video.getAttribute('src')) ?? '';
    expect(src).toMatch(/^\/media\/.+\/demo\/video\.mp4$/);

    const full = await request.get(src);
    expect(full.status()).toBe(200);
    expect(full.headers()['content-type']).toBe('video/mp4');
    expect(full.headers()['accept-ranges']).toBe('bytes');
    const part = await request.get(src, { headers: { range: 'bytes=0-99' } });
    expect(part.status()).toBe(206);
    expect(part.headers()['content-range']).toMatch(/^bytes 0-99\/\d+$/);
    expect((await part.body()).length).toBe(100);

    const raw = (await page.locator('script[type="application/ld+json"]').allTextContents()).find(
      (t) => t.includes('"VideoObject"'),
    );
    const ld = JSON.parse(raw ?? '{}') as Record<string, string>;
    expect(ld['name']).toBe('Cuplikan');
    expect(ld['contentUrl']).toMatch(/^http.+video\.mp4$/);
    expect(ld['thumbnailUrl']).toMatch(/^http.+hero\.svg$/);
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
