import { expect, test } from '@playwright/test';

import { accessToken } from './auth';
import { png } from './images';

// Halaman AI (ADR 0028). E2E memakai penyedia AI palsu (APP_ENV=test, scripts/e2e-env.mjs):
// tanpa jaringan dan tanpa biaya. Situs Demo A: modul `ai` menyala; Demo B: mati.

test.describe('AI per situs', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('status, uji coba, dan pemakaian bertambah', async ({ page }, info) => {
    await page.goto('/sites/demo-a');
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

  test('modul mati: form nonaktif dan arahan ke Pengaturan', async ({ page }) => {
    await page.goto('/sites/demo-b/ai');
    await expect(page.getByTestId('ai-module')).toContainText('Mati');
    await expect(page.getByRole('note')).toContainText('Pengaturan → Modul');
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
});
