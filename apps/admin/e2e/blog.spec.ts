import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { accessToken } from './auth';

// Editor blog (ADR 0016) di Situs Demo A (modul blog aktif, host localhost).
// Situs publik lokal berjalan di port 4329 dengan data yang sama.
const WEB = 'http://localhost:4329';
const publicGet = (request: APIRequestContext, path: string) =>
  request.get(`${WEB}${path}`, { headers: { host: 'localhost:4329' } });

const uniqueSlug = (prefix: string, project: string) =>
  `${prefix}-${project}-${String(Date.now() % 1_000_000)}`;

/** Kumpulkan error konsol (termasuk pelanggaran CSP) dan error JavaScript. */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function createPost(page: Page, title: string, slug: string) {
  await page.goto('/sites/demo-a/blog');
  await page.getByLabel('Judul').fill(title);
  await page.getByLabel('Alamat (slug)').fill(slug);
  await page.getByRole('button', { name: 'Buat artikel (draf)' }).click();
  await expect(page.getByTestId('post-state')).toHaveText('Draf (belum terbit)');
}

async function saveDraft(page: Page) {
  await page.getByRole('button', { name: 'Simpan draf' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Draf tersimpan' })).toBeVisible();
}

test.describe('Editor blog', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('buat → tulis (Tiptap) → pengaturan → pratinjau → terbitkan', async ({
    page,
    request,
  }, info) => {
    const errors = trackErrors(page);
    const slug = uniqueSlug('artikel-uji', info.project.name);
    await createPost(page, 'Artikel uji', slug);

    await page.getByLabel('Ringkasan').fill('Ringkasan artikel uji.');
    const body = page.getByRole('textbox', { name: 'Isi' });
    await body.click();
    await page.keyboard.type('Subjudul uji');
    await page.getByLabel('Gaya teks').selectOption('h2');
    await body.press('End');
    await body.press('Enter');
    await page.keyboard.type('Teks biasa lalu ');
    await page.getByRole('button', { name: 'Tebal' }).click();
    await page.keyboard.type('tebal');
    await expect(body.locator('h2')).toHaveText('Subjudul uji');
    await expect(body.locator('strong')).toHaveText('tebal');

    await page.getByRole('button', { name: '+ Tambah pertanyaan' }).click();
    await page.getByRole('textbox', { name: 'Pertanyaan', exact: true }).fill('Apakah ini uji?');
    await page.getByRole('textbox', { name: 'Jawaban' }).fill('Ya, ini uji otomatis.');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await saveDraft(page);

    // Pengaturan berlaku langsung: kategori & tag.
    await page.getByRole('checkbox', { name: 'Tips' }).check();
    await page.getByRole('checkbox', { name: 'Pemula' }).check();
    await page.getByRole('button', { name: 'Simpan pengaturan' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Pengaturan artikel disimpan' }),
    ).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Tips' })).toBeChecked();

    // Belum terbit: situs publik 404.
    expect((await publicGet(request, `/blog/${slug}`)).status()).toBe(404);

    // Pratinjau dengan tema asli.
    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Pratinjau' }).click();
    const preview = await popupPromise;
    await preview.waitForLoadState();
    expect(preview.url()).toMatch(/^http:\/\/localhost:4329\/preview\/[A-Za-z0-9_-]{43}$/);
    await expect(preview.locator('[data-preview]')).toBeVisible();
    await expect(preview.getByRole('heading', { level: 1, name: 'Artikel uji' })).toBeVisible();
    await expect(preview.getByRole('heading', { level: 2, name: 'Subjudul uji' })).toBeVisible();
    await expect(preview.locator('strong', { hasText: 'tebal' })).toBeVisible();
    await expect(preview.getByText('Apakah ini uji?')).toBeVisible();
    expect(await preview.locator('meta[name="robots"]').getAttribute('content')).toMatch(
      /^noindex/,
    );
    await preview.close();

    // Terbitkan → tampil di situs publik, alamat terkunci.
    await page.getByRole('button', { name: 'Terbitkan sekarang' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Artikel diterbitkan' })).toBeVisible();
    await expect(page.getByTestId('post-state')).toHaveText('Terbit');
    await expect(page.locator('#slug')).toHaveAttribute('readonly', '');
    const live = await publicGet(request, `/blog/${slug}`);
    expect(live.status()).toBe(200);
    const html = await live.text();
    expect(html).toContain('<h2>Subjudul uji</h2>');
    expect(html).toContain('<strong>tebal</strong>');
    expect(html).toContain('/blog/category/tips');

    // Perubahan berikutnya hanya draf sampai "Terbitkan perubahan".
    await page.getByLabel('Judul artikel').fill('Artikel uji (revisi)');
    await saveDraft(page);
    await page.reload();
    await expect(page.getByTestId('post-state')).toHaveText('Terbit, ada perubahan belum terbit');
    expect(await (await publicGet(request, `/blog/${slug}`)).text()).not.toContain('(revisi)');
    await page.getByRole('button', { name: 'Terbitkan perubahan' }).click();
    await expect(page.getByTestId('post-state')).toHaveText('Terbit');
    expect(await (await publicGet(request, `/blog/${slug}`)).text()).toContain('(revisi)');

    await page.goto('/sites/demo-a/activity');
    await expect(page.getByTestId('activity')).toContainText('Menerbitkan artikel');
    await expect(page.getByTestId('activity')).toContainText('Mengubah pengaturan artikel');
    expect(errors).toEqual([]);
  });

  test('jadwalkan → tersembunyi di situs → batalkan jadwal', async ({ page, request }, info) => {
    const slug = uniqueSlug('artikel-jadwal', info.project.name);
    await createPost(page, 'Artikel terjadwal', slug);
    await page.getByRole('textbox', { name: 'Isi' }).click();
    await page.keyboard.type('Isi yang akan terbit besok.');
    await saveDraft(page);

    await expect(page.getByLabel('Atau jadwalkan terbit (WIB)')).toHaveValue(/T08:00$/);
    await page.getByRole('button', { name: 'Jadwalkan' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Jadwal disimpan' })).toBeVisible();
    await expect(page.getByTestId('post-state')).toHaveText('Terjadwal');
    await expect(page.getByTestId('post-date')).toContainText('Dijadwalkan');
    expect((await publicGet(request, `/blog/${slug}`)).status()).toBe(404);

    // Waktu lampau ditolak.
    await page.getByLabel('Jadwal terbit (WIB)').fill('2020-01-01T08:00');
    await page.getByLabel('Jadwal terbit (WIB)').evaluate((el) => {
      el.removeAttribute('min');
    });
    await page.getByRole('button', { name: 'Simpan jadwal' }).click();
    await expect(page.getByRole('alert')).toContainText('Waktu jadwal harus di masa depan');

    await page.getByRole('button', { name: 'Batalkan jadwal' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Jadwal dibatalkan' })).toBeVisible();
    await expect(page.getByTestId('post-state')).toHaveText('Draf (belum terbit)');
  });

  test('kategori & tag: tambah, ganti nama, hapus; slug ganda ditolak', async ({ page }, info) => {
    const slug = uniqueSlug('kat', info.project.name);
    await page.goto('/sites/demo-a/blog/terms');
    const newCategory = page.getByRole('form', { name: 'Kategori baru' });
    await newCategory.getByLabel('Nama (Indonesia)').fill('Kategori Uji');
    await newCategory.getByLabel('Alamat (slug)').fill('tips');
    await newCategory.getByRole('button', { name: 'Tambah kategori' }).click();
    await expect(page.getByRole('alert')).toContainText('sudah dipakai');

    await newCategory.getByLabel('Alamat (slug)').fill(slug);
    await newCategory.getByRole('button', { name: 'Tambah kategori' }).click();
    await expect(page.getByRole('status')).toHaveText('Tersimpan.');
    const row = page.locator(`[data-slug="${slug}"]`);
    await expect(row.getByLabel('Nama (Indonesia)')).toHaveValue('Kategori Uji');

    await row.getByLabel('Nama (Inggris)').fill('Test Category');
    await row.getByRole('button', { name: 'Simpan nama' }).click();
    await expect(page.getByRole('status')).toHaveText('Nama diubah.');
    await expect(row.getByLabel('Nama (Inggris)')).toHaveValue('Test Category');

    await row.getByText('Hapus', { exact: true }).click();
    await row.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toHaveText('Dihapus. Artikelnya tetap ada.');
    await expect(page.locator(`[data-slug="${slug}"]`)).toHaveCount(0);
  });

  test('situs tanpa modul blog & API draf ditolak dengan benar', async ({ page, request }) => {
    await page.goto('/sites/demo-b/blog');
    await expect(page.getByText('Modul blog belum aktif')).toBeVisible();

    const headers = {
      'cf-access-jwt-assertion': await accessToken(),
      origin: 'http://localhost:4330',
      'content-type': 'application/json',
    };
    const url = '/api/sites/demo-a/posts/demo-a-post-memulai-situs-pertama/draft';
    const offB = await request.post(
      '/api/sites/demo-b/posts/demo-a-post-memulai-situs-pertama/draft',
      {
        headers,
        data: { locale: 'en', title: 'x', content: { type: 'doc', content: [] } },
      },
    );
    expect(offB.status()).toBe(404);
    const missing = await request.post('/api/sites/demo-a/posts/tidak-ada/draft', {
      headers,
      data: { locale: 'id', title: 'x', content: { type: 'doc', content: [] } },
    });
    expect(missing.status()).toBe(404);
    const unsafe = await request.post(url, {
      headers,
      data: {
        locale: 'id',
        title: 'x',
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'klik',
                  marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
                },
              ],
            },
          ],
        },
      },
    });
    expect(unsafe.status()).toBe(422);
  });
});
