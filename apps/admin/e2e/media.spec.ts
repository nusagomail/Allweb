import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

import { expect, test, type Page } from '@playwright/test';

import { accessToken } from './auth';

// Media library (Fase 2 tugas 1, ADR 0023) di Situs Demo A. Tiap viewport memakai nama file
// sendiri supaya tes paralel tidak saling bertabrakan.

/** PNG polos berukuran w×h (tanpa library). */
function png(w: number, h: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = (crcTable[(c ^ x) & 0xff] ?? 0) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8 bit, RGB
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([30, 120, 200], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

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
