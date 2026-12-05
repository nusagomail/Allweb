import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { accessToken } from './auth';
import { png } from './images';

// Media library (Fase 2 tugas 1, ADR 0023) di Situs Demo A. Tiap viewport memakai nama file
// sendiri supaya tes paralel tidak saling bertabrakan.

const noOverflow = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

test.describe('Media library', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('unggah (versi WebP dibuat browser) → cari → ubah alt & fokus → hapus', async ({
    page,
  }, info) => {
    const name = `uji-${info.project.name}.png`;
    await page.goto('/sites/demo-a/media');
    await noOverflow(page);

    const uploader = page.getByTestId('media-uploader');
    await expect(uploader.getByRole('button', { name: 'Unggah' })).toBeEnabled();
    await uploader
      .getByLabel('File')
      .setInputFiles({ name, mimeType: 'image/png', buffer: png(1200, 800) });
    await uploader.getByLabel('Folder (opsional)').fill(`uji/${info.project.name}`);
    await uploader.getByRole('button', { name: 'Unggah' }).click();
    await expect(page.getByRole('status')).toContainText('Berhasil diunggah', { timeout: 20_000 });

    // Cari berdasarkan nama.
    await page.getByRole('searchbox', { name: 'Cari' }).fill(`uji-${info.project.name}`);
    await page.getByRole('button', { name: 'Terapkan' }).click();
    await expect(page.getByTestId('media-count')).toContainText('1 media');
    await page.getByTestId('media-grid').getByRole('link', { name: name }).click();

    // Versi kecil (480 & 960 px) dibuat di browser, lebih kecil dari asli (1200 px).
    await expect(page.getByTestId('media-variants')).toContainText('480 px');
    await expect(page.getByTestId('media-variants')).toContainText('960 px');
    await expect(page.getByTestId('focal-picker')).toBeVisible();
    await noOverflow(page);

    // Folder tidak sah ditolak.
    await page.getByLabel('Folder').fill('../rahasia');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('alert')).toContainText('Folder');

    await page.getByLabel('Folder').fill(`uji/${info.project.name}`);
    await page.getByLabel('Indonesia').fill(`Kotak biru ${info.project.name}`);
    await page.getByLabel('Kiri–kanan (%)').fill('20');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');
    await expect(page.getByLabel('Indonesia')).toHaveValue(`Kotak biru ${info.project.name}`);
    await expect(page.getByLabel('Kiri–kanan (%)')).toHaveValue('20');

    // Pencarian juga mencocokkan teks alternatif.
    await page.goto(
      `/sites/demo-a/media?q=${encodeURIComponent(`kotak biru ${info.project.name}`)}`,
    );
    await expect(page.getByTestId('media-count')).toContainText('1 media');
    await page.getByTestId('media-grid').getByRole('link', { name: name }).click();

    // Belum dipakai: bisa dihapus.
    await page.getByText('Hapus media').click();
    await page.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toContainText('Media dihapus');
  });

  test('media yang masih dipakai tidak bisa dihapus', async ({ page }) => {
    await page.goto('/sites/demo-a/media?folder=demo');
    await page.getByTestId('media-grid').getByRole('link', { name: 'hero.svg' }).click();
    await expect(page.getByTestId('media-usage')).not.toBeEmpty();
    await page.getByText('Hapus media').click();
    await expect(page.getByRole('button', { name: 'Ya, hapus' })).toHaveCount(0);
    await expect(page.getByText('Tidak bisa dihapus')).toBeVisible();
  });

  test('server menolak file yang bukan gambar walau mengaku PNG', async ({ page }) => {
    await page.goto('/sites/demo-a/media');
    const res = await page.request.post('/api/sites/demo-a/media', {
      headers: { origin: new URL(page.url()).origin },
      multipart: {
        file: {
          name: 'jahat.png',
          mimeType: 'image/png',
          buffer: Buffer.from('<html><script>alert(1)</script></html>'),
        },
      },
    });
    expect(res.status()).toBe(422);
  });

  test('video: unggah MP4 → detail dengan pemutar; video palsu ditolak; hapus', async ({
    page,
  }, info) => {
    const mp4 = readFileSync(
      join(import.meta.dirname, '../../../packages/db/seed/media/video.mp4'),
    );
    const name = `klip-${info.project.name}.mp4`;
    await page.goto('/sites/demo-a/media');
    const uploader = page.getByTestId('media-uploader');
    await expect(uploader.getByRole('button', { name: 'Unggah' })).toBeEnabled();
    await uploader.getByLabel('File').setInputFiles({ name, mimeType: 'video/mp4', buffer: mp4 });
    await uploader.getByLabel('Folder (opsional)').fill(`video/${info.project.name}`);
    await uploader.getByRole('button', { name: 'Unggah' }).click();
    await expect(page.getByRole('status')).toContainText('Berhasil diunggah', { timeout: 20_000 });

    await page.getByTestId('media-grid').getByRole('link', { name }).click();
    await expect(page.getByTestId('media-video')).toHaveAttribute('src', /original\.mp4$/);
    await expect(page.getByText('Video MP4')).toBeVisible();
    await expect(page.getByTestId('focal-picker')).toHaveCount(0);
    // Pratinjau admin mendukung Range (dibutuhkan pemutar video).
    const src = (await page.getByTestId('media-video').getAttribute('src')) ?? '';
    const part = await page.request.get(src, { headers: { range: 'bytes=0-15' } });
    expect(part.status()).toBe(206);

    await page.getByText('Hapus media').click();
    await page.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toContainText('Media dihapus');

    // Isi bukan video walau mengaku MP4 → 422; tanpa ukuran pasti → ditolak.
    const res = await page.request.post('/api/sites/demo-a/media/video?name=jahat.mp4', {
      headers: { origin: new URL(page.url()).origin, 'content-type': 'video/mp4' },
      data: Buffer.from('<html><script>alert(1)</script></html>'),
    });
    expect(res.status()).toBe(422);
  });
});
