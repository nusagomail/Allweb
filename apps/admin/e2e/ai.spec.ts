import { expect, test } from '@playwright/test';

import { accessToken } from './auth';
import { png } from './images';
import { openMenu } from './menu';

// Halaman AI (ADR 0028). E2E memakai penyedia AI palsu (APP_ENV=test, scripts/e2e-env.mjs):
// tanpa jaringan dan tanpa biaya. Situs Demo A: modul `ai` menyala; Demo B: mati.

test.describe('AI per situs', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('status, uji coba, dan pemakaian bertambah', async ({ page }, info) => {
    await page.goto('/sites/demo-a');
    await openMenu(page);
    const menu = page.getByRole('navigation', { name: 'Menu Situs Demo A' });
    await menu.getByRole('link', { name: 'AI', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'AI' })).toBeVisible();
    await expect(page.getByTestId('ai-service')).toHaveText('Aktif');
    await expect(page.getByTestId('ai-module')).toContainText('Menyala');
    const usage = async () =>
      Number(/(\d+) dari/.exec((await page.getByTestId('ai-usage').textContent()) ?? '')?.[1]);
    const before = await usage();

    const question = `Halo dari ${info.project.name}`;
    await page.getByLabel('Pertanyaan').fill(question);
    await page.getByRole('button', { name: 'Kirim ke AI' }).click();
    await expect(page.getByTestId('ai-answer')).toContainText(`[AI tes:test] ${question}`);
    await expect(page.getByLabel('Pertanyaan')).toHaveValue(question);
    expect(await usage()).toBeGreaterThan(before);
  });

  test('index ulang konten masuk antrean (ADR 0031)', async ({ page }) => {
    await page.goto('/sites/demo-a/ai');
    const card = page.getByTestId('ai-index');
    await card.getByRole('button', { name: 'Index ulang semua konten' }).click();
    // Demo A punya halaman & artikel; antrean palsu di mode tes menerima semuanya.
    await expect(page.getByTestId('ai-index-result')).toContainText(/[1-9]\d* konten dimasukkan/);

    // Situs tanpa modul AI: tombol mati dan permintaan langsung ditolak.
    await page.goto('/sites/demo-b/ai');
    await expect(
      page.getByTestId('ai-index').getByRole('button', { name: 'Index ulang semua konten' }),
    ).toBeDisabled();
    const res = await page.request.post('/sites/demo-b/ai', {
      form: { action: 'reindex' },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(422);
  });

  test('modul mati: form nonaktif dan arahan ke Pengaturan', async ({ page }) => {
    await page.goto('/sites/demo-b/ai');
    await expect(page.getByTestId('ai-module')).toContainText('Mati');
    await expect(page.getByRole('note').first()).toContainText('Pengaturan → Modul');
    await expect(page.getByRole('button', { name: 'Kirim ke AI' })).toBeDisabled();

    // Permintaan langsung tetap ditolak di server.
    const res = await page.request.post('/sites/demo-b/ai', {
      form: { prompt: 'Halo' },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(422);
    expect(await res.text()).toContain('Fitur AI dimatikan untuk situs ini');
  });

  test('asisten artikel: ringkasan, SEO, dan draf paragraf hanya mengisi saran', async ({
    page,
  }, info) => {
    const slug = `uji-ai-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-a/blog');
    await page.getByLabel('Judul').fill('Roti tanpa pengawet');
    await page.getByLabel('Alamat (slug)').fill(slug);
    await page.getByRole('button', { name: 'Buat artikel (draf)' }).click();
    await expect(page.getByTestId('post-state')).toHaveText('Draf (belum terbit)');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Ringkas dengan AI' }).click();
    await expect(page.getByLabel('Ringkasan')).toHaveValue(/^\[AI tes:assistant\]/);
    await expect(page.getByRole('status')).toContainText('Saran AI dimasukkan');
    await expect(page.getByText('Ada perubahan yang belum disimpan.')).toBeVisible();

    await page.getByText('SEO (opsional)').click();
    await page.getByRole('button', { name: 'Sarankan SEO dengan AI' }).click();
    await expect(page.getByLabel('Judul untuk mesin pencari')).toHaveValue(
      '[AI tes:assistant] title',
    );
    await expect(page.getByLabel('Deskripsi untuk mesin pencari')).toHaveValue(
      '[AI tes:assistant] description',
    );

    await page.getByText('Bantu tulis dengan AI').click();
    await page.getByLabel('Poin-poin yang ingin dibahas').fill('dipanggang tiap pagi');
    await page.getByRole('button', { name: 'Buat draf paragraf' }).click();
    await expect(page.getByRole('textbox', { name: 'Isi' })).toContainText(
      '[AI tes:assistant] Judul: Roti tanpa pengawet',
    );

    // Saran tersimpan hanya setelah pemilik menekan Simpan draf.
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status')).toContainText('Draf tersimpan');
  });

  test('asisten halaman: saran SEO; situs dengan AI mati tanpa tombol', async ({ page }) => {
    await page.goto('/sites/demo-a/pages/demo-a-page-home');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await page.getByText('SEO (opsional)').click();
    await page.getByRole('button', { name: 'Sarankan SEO dengan AI' }).click();
    await expect(page.getByLabel('Judul untuk mesin pencari')).toHaveValue(
      '[AI tes:assistant] title',
    );

    await page.goto('/sites/demo-b/pages/demo-b-page-home');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await page.getByText('SEO (opsional)').click();
    await expect(page.getByRole('button', { name: 'Sarankan SEO dengan AI' })).toHaveCount(0);
    const res = await page.request.post('/api/sites/demo-b/ai/assist', {
      data: { task: 'seo', locale: 'id', title: 'Halo', text: '' },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(403);
  });

  test('alt gambar dari AI diisi sebagai saran, disimpan setelah ditinjau', async ({
    page,
  }, info) => {
    const name = `ai-alt-${info.project.name}.png`;
    await page.goto('/sites/demo-a/media');
    const uploader = page.getByTestId('media-uploader');
    await expect(uploader.getByRole('button', { name: 'Unggah' })).toBeEnabled();
    await uploader
      .getByLabel('File')
      .setInputFiles({ name, mimeType: 'image/png', buffer: png(640, 400) });
    await uploader.getByRole('button', { name: 'Unggah' }).click();
    await expect(page.getByRole('status')).toContainText('Berhasil diunggah', { timeout: 20_000 });
    await page.goto(`/sites/demo-a/media?q=${encodeURIComponent(`ai-alt-${info.project.name}`)}`);
    await page.getByTestId('media-grid').getByRole('link', { name }).first().click();

    await page.getByRole('button', { name: 'Isi alt dengan AI' }).click();
    await expect(page.getByRole('status')).toContainText('Saran AI sudah diisi');
    await expect(page.getByLabel('Indonesia')).toHaveValue('[AI tes:assistant:gambar] id');
    await expect(page.getByLabel('Inggris')).toHaveValue('[AI tes:assistant:gambar] en');
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');
    await expect(page.getByLabel('Indonesia')).toHaveValue('[AI tes:assistant:gambar] id');

    await page.getByText('Hapus media').click();
    await page.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toContainText('Media dihapus');
  });

  test('terjemahan AI halaman: teks diterjemahkan, susunan blok disalin (belum disimpan)', async ({
    page,
  }) => {
    page.on('dialog', (d) => void d.accept());
    await page.goto('/sites/demo-a/pages/demo-a-page-home?lang=en');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const count = await page.locator('.blocks > li').count();
    const translate = page.getByRole('region', { name: 'Terjemahan AI' });
    await expect(translate.getByLabel('Terjemahkan dari')).toHaveValue('id');
    await translate.getByRole('button', { name: 'Buat draf terjemahan' }).click();
    await expect(page.getByRole('status')).toContainText('Draf terjemahan dari bahasa Indonesia');
    await expect(page.getByLabel('Judul halaman')).toHaveValue(/^\[AI tes:translate\] t\d+$/);
    await expect(page.locator('.blocks > li')).toHaveCount(count);
    await expect(page.locator('.rte-content').first()).toContainText('[AI tes:translate]');
    await expect(page.getByText('Ada perubahan yang belum disimpan.')).toBeVisible();
  });

  test('terjemahan AI artikel: draf bahasa Inggris dari Indonesia lalu disimpan', async ({
    page,
  }, info) => {
    page.on('dialog', (d) => void d.accept());
    const slug = `uji-terjemah-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-a/blog');
    await page.getByLabel('Judul').fill('Roti pagi');
    await page.getByLabel('Alamat (slug)').fill(slug);
    await page.getByRole('button', { name: 'Buat artikel (draf)' }).click();
    await expect(page.getByTestId('post-state')).toHaveText('Draf (belum terbit)');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await page.getByLabel('Ringkasan').fill('Roti hangat setiap pagi.');
    await page.getByRole('textbox', { name: 'Isi' }).click();
    await page.keyboard.type('Kami memanggang roti sejak subuh.');
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status')).toContainText('Draf tersimpan');

    await page.goto(`${page.url().split('?')[0] ?? ''}?lang=en`);
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await page
      .getByRole('region', { name: 'Terjemahan AI' })
      .getByRole('button', { name: 'Buat draf terjemahan' })
      .click();
    await expect(page.getByLabel('Judul artikel')).toHaveValue('[AI tes:translate] t0');
    await expect(page.getByLabel('Ringkasan')).toHaveValue('[AI tes:translate] t1');
    await expect(page.getByRole('textbox', { name: 'Isi' })).toContainText('[AI tes:translate] t2');
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status')).toContainText('Draf tersimpan');
    await page.reload();
    await expect(page.getByLabel('Judul artikel')).toHaveValue('[AI tes:translate] t0');
  });
});
