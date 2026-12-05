import { expect, test, type APIRequestContext } from '@playwright/test';

import { accessToken } from './auth';

// Editor halaman (ADR 0015) di Situs Demo B (bahasa utama en, host situs-b.localhost).
// Situs publik lokal berjalan di port 4329 dengan data yang sama.
const WEB = 'http://localhost:4329';
const publicGet = (request: APIRequestContext, path: string) =>
  request.get(`${WEB}${path}`, { headers: { host: 'situs-b.localhost:4329' } });

test.describe('Editor halaman', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('buat → isi blok → simpan → pratinjau → terbitkan', async ({ page, request }, info) => {
    const slug = `uji-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-b/pages');
    await page.getByLabel('Judul').fill('Halaman uji');
    await page.getByLabel('Alamat (slug)').fill(slug);
    await page.getByRole('button', { name: 'Buat halaman (draf)' }).click();
    await expect(page.getByTestId('page-state')).toHaveText('Draf (belum pernah terbit)');
    // Editor = island `client:idle`: klik sebelum hidrasi tidak berefek.
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    // Blok hero lalu FAQ, kemudian FAQ dipindah ke atas.
    const addType = page.getByLabel('Tambah blok');
    await addType.selectOption({ label: 'Hero (pembuka)' });
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    await page
      .locator('[data-block-type="hero"]')
      .getByLabel(/^Judul/)
      .fill('Halo dari editor');
    await addType.selectOption({ label: 'Tanya jawab (FAQ)' });
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    const faq = page.locator('[data-block-type="faq"]');
    await faq.getByRole('textbox', { name: /^Pertanyaan/ }).fill('Apakah ini uji?');
    await faq.getByRole('textbox', { name: /^Jawaban/ }).fill('Ya, ini uji otomatis.');
    await page.getByRole('button', { name: 'Naikkan blok 2' }).click();
    await expect(page.locator('.blocks > li').first()).toHaveAttribute('data-block-type', 'faq');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Draf tersimpan' })).toBeVisible();

    // Belum terbit: situs publik 404.
    expect((await publicGet(request, `/${slug}`)).status()).toBe(404);

    // Pratinjau dengan tema asli di tab baru.
    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Pratinjau' }).click();
    const preview = await popupPromise;
    await preview.waitForLoadState();
    expect(preview.url()).toMatch(/^http:\/\/situs-b\.localhost:4329\/preview\/[A-Za-z0-9_-]{43}$/);
    await expect(preview.locator('[data-preview]')).toBeVisible();
    await expect(preview.getByRole('heading', { name: 'Halo dari editor' })).toBeVisible();
    await expect(preview.getByText('Apakah ini uji?')).toBeVisible();
    expect(await preview.locator('meta[name="robots"]').getAttribute('content')).toMatch(
      /^noindex/,
    );
    await preview.close();

    // Terbitkan → tampil di situs publik.
    await page.getByRole('button', { name: 'Terbitkan' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Halaman diterbitkan' })).toBeVisible();
    await expect(page.getByTestId('page-state')).toHaveText('Terbit');
    const live = await publicGet(request, `/${slug}`);
    expect(live.status()).toBe(200);
    expect(await live.text()).toContain('Halo dari editor');

    // Tercatat di aktivitas.
    await page.goto('/sites/demo-b/activity');
    await expect(page.getByTestId('activity')).toContainText('Menerbitkan halaman');
    await expect(page.getByTestId('activity')).toContainText('Membuat halaman');
  });

  test('isian wajib kosong → tidak tersimpan, kesalahan ditandai', async ({ page }, info) => {
    const slug = `uji-validasi-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-b/pages');
    await page.getByLabel('Judul').fill('Uji validasi');
    await page.getByLabel('Alamat (slug)').fill(slug);
    await page.getByRole('button', { name: 'Buat halaman (draf)' }).click();
    await expect(page.getByTestId('page-state')).toBeVisible();
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    await page.getByLabel('Tambah blok').selectOption({ label: 'Ajakan (CTA)' });
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Belum tersimpan' })).toBeVisible();
    await expect(page.locator('.block.has-error')).toHaveCount(1);
    // Ada perubahan belum tersimpan: tombol terbit disembunyikan.
    await expect(page.getByRole('button', { name: 'Terbitkan' })).toHaveCount(0);
  });

  test('API draf: origin asing, situs lain, bahasa nonaktif ditolak', async ({ request }) => {
    const headers = {
      'cf-access-jwt-assertion': await accessToken(),
      'content-type': 'application/json',
    };
    const body = JSON.stringify({ locale: 'id', title: 'X', blocks: [] });
    // Halaman "tentang" milik Situs Demo A, diakses lewat URL Situs Demo B.
    const url = '/api/sites/demo-b/pages/demo-a-page-tentang/draft';
    const foreign = await request.post(url, {
      headers: { ...headers, origin: 'https://jahat.example' },
      data: body,
    });
    expect(foreign.status()).toBe(403);
    const cross = await request.post(url, {
      headers: { ...headers, origin: 'http://localhost:4330' },
      data: body,
    });
    expect(cross.status()).toBe(404);
    const draftSite = await request.post('/api/sites/demo-draft/pages/x/draft', {
      headers: { ...headers, origin: 'http://localhost:4330' },
      data: JSON.stringify({ locale: 'en', title: 'X', blocks: [] }),
    });
    expect(draftSite.status()).toBe(400);
  });

  test('pratinjau: token acak / salah situs → 404 tanpa cache', async ({ request }) => {
    const res = await publicGet(request, `/preview/${'a'.repeat(43)}`);
    expect(res.status()).toBe(404);
    expect(res.headers()['cache-control']).toBe('no-store');
  });
});

test('editor halaman berisi 15 blok tidak melebar di layar kecil', async ({ page, context }) => {
  await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  await page.goto('/sites/demo-a/pages/demo-a-page-home');
  await expect(page.locator('.blocks > li')).toHaveCount(15);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
