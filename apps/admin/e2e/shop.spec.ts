import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { accessToken } from './auth';

// Admin toko (ADR 0035) di Situs Demo A (modul toko aktif, host localhost). Situs publik lokal
// berjalan di port 4329 dengan database yang sama.
const WEB = 'http://localhost:4329';
const publicGet = (request: APIRequestContext, path: string) =>
  request.get(`${WEB}${path}`, { headers: { host: 'localhost:4329' } });

const uniqueSlug = (prefix: string, project: string, retry: number) =>
  `${prefix}-${project}-${String(retry)}-${String(Date.now() % 1_000_000)}`;

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function createProduct(page: Page, name: string, slug: string, price: string) {
  await page.goto('/sites/demo-a/shop');
  await page.getByLabel('Nama produk').fill(name);
  await page.getByLabel('Alamat (slug)').fill(slug);
  await page.getByLabel('Harga (Rp)').fill(price);
  await page.getByRole('button', { name: 'Buat produk (draf)' }).click();
  await expect(page.getByTestId('product-state')).toHaveText('Draf (tidak tampil di toko)');
}

const variant = (page: Page, n: number) => page.getByRole('form', { name: `Pilihan ${String(n)}` });

test.describe('Admin toko', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('buat → isi → pilihan & stok → foto → terbitkan → tampil di toko → sembunyikan', async ({
    page,
    request,
  }, info) => {
    const errors = trackErrors(page);
    const slug = uniqueSlug('produk-uji', info.project.name, info.retry);
    await createProduct(page, 'Produk Uji', slug, '75.000');
    expect((await publicGet(request, `/shop/${slug}`)).status()).toBe(404);

    // Isi (bahasa Indonesia) + deskripsi lewat editor teks.
    await page.getByLabel('Ringkasan singkat').fill('Ringkasan produk uji.');
    const desc = page.getByRole('textbox', { name: 'Deskripsi' });
    await desc.click();
    await page.keyboard.type('Deskripsi produk uji yang lengkap.');
    await page.getByRole('button', { name: 'Simpan isi' }).click();
    await expect(page.getByRole('status')).toHaveText('Isi produk disimpan.');
    await expect(desc).toContainText('Deskripsi produk uji yang lengkap.');

    // Pilihan pertama jadi "Kecil" dengan stok 2; tambah "Besar" dengan harga coret.
    await variant(page, 1).getByLabel('Nama pilihan').fill('Kecil');
    await variant(page, 1).getByLabel('Stok').fill('2');
    await variant(page, 1).getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('status')).toHaveText('Pilihan produk disimpan.');

    await page.locator('summary', { hasText: 'Tambah pilihan baru' }).click();
    const add = page
      .locator('form')
      .filter({ has: page.getByRole('button', { name: 'Tambah pilihan' }) });
    await add.getByLabel('Nama pilihan').fill('Besar');
    await add.getByLabel('Harga (Rp)').fill('90000');
    await add.getByLabel('Harga coret').fill('80000');
    await add.getByRole('button', { name: 'Tambah pilihan' }).click();
    await expect(page.getByRole('alert')).toContainText('Harga coret harus lebih tinggi');
    await page.locator('summary', { hasText: 'Tambah pilihan baru' }).click();
    await add.getByLabel('Nama pilihan').fill('Besar');
    await add.getByLabel('Harga (Rp)').fill('90000');
    await add.getByLabel('Harga coret').fill('110.000');
    await add.getByRole('button', { name: 'Tambah pilihan' }).click();
    await expect(page.getByTestId('variant-list').locator('li')).toHaveCount(2);
    await expect(variant(page, 2)).toContainText('Rp 90.000');

    // Foto dari pustaka media (seed punya gambar).
    await page.getByLabel('Tambah foto').selectOption({ index: 0 });
    await page.getByRole('button', { name: 'Tambah', exact: true }).click();
    await expect(page.getByTestId('product-images').locator('li')).toHaveCount(1);
    await expect(page.getByTestId('product-images')).toContainText('Sampul');

    // Terbitkan sekarang → tampil di toko publik.
    await page.getByRole('button', { name: 'Terbitkan' }).click();
    await expect(page.getByTestId('product-state')).toHaveText('Terbit (tampil di toko)');
    const res = await publicGet(request, `/shop/${slug}`);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain('Produk Uji');
    expect(html).toContain('Deskripsi produk uji yang lengkap.');
    expect(html).toContain('Sisa 2');
    expect(html).toContain('"AggregateOffer"');

    // Alamat terkunci setelah terbit.
    await expect(page.locator('#slug')).toHaveAttribute('readonly', '');

    await page.getByRole('button', { name: 'Sembunyikan dari toko' }).click();
    await expect(page.getByTestId('product-state')).toHaveText('Draf (tidak tampil di toko)');
    expect((await publicGet(request, `/shop/${slug}`)).status()).toBe(404);

    // Tercatat di aktivitas & daftar.
    await page.goto('/sites/demo-a/shop');
    await expect(page.getByTestId('product-list')).toContainText('Produk Uji');
    // 422 = penolakan validasi yang memang diuji di atas (harga coret).
    expect(errors.filter((e) => !e.includes('status of 422'))).toEqual([]);
  });

  test('bahasa Inggris, jadwal, dan hapus produk', async ({ page, request }, info) => {
    const slug = uniqueSlug('produk-jadwal', info.project.name, info.retry);
    await createProduct(page, 'Produk Jadwal', slug, '10000');

    await page.getByRole('link', { name: /Inggris/ }).click();
    await page.getByLabel('Nama produk').fill('Scheduled Product');
    await page.getByRole('button', { name: 'Simpan isi' }).click();
    await expect(page.getByRole('status')).toHaveText('Isi produk disimpan.');
    await expect(page.getByRole('link', { name: /Inggris/ })).toContainText('terisi');

    await page.getByLabel('Jadwalkan (WIB)').check();
    await page.getByRole('button', { name: 'Terbitkan' }).click();
    await expect(page.getByTestId('product-state')).toHaveText('Terjadwal');
    expect((await publicGet(request, `/en/shop/${slug}`)).status()).toBe(404);
    await page.getByRole('button', { name: 'Batalkan jadwal' }).click();
    await expect(page.getByTestId('product-state')).toHaveText('Draf (tidak tampil di toko)');

    await page.getByLabel(/untuk mengonfirmasi/).fill('salah');
    await page.getByRole('button', { name: 'Hapus produk' }).click();
    await expect(page.getByRole('alert')).toContainText('Ketik alamat produk');
    await page.getByLabel(/untuk mengonfirmasi/).fill(slug);
    await page.getByRole('button', { name: 'Hapus produk' }).click();
    await expect(page.getByRole('status')).toHaveText('Produk dihapus.');
    await expect(page.getByTestId('product-list')).not.toContainText('Produk Jadwal');
  });

  test('situs tanpa modul toko: petunjuk menyalakan, editor 404', async ({ page }) => {
    await page.goto('/sites/demo-b/shop');
    await expect(page.getByText('Modul toko belum aktif')).toBeVisible();
    const res = await page.goto('/sites/demo-b/shop/tidak-ada');
    expect(res?.status()).toBe(404);
  });
});
