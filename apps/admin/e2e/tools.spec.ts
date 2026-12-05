import { expect, test } from '@playwright/test';

import { accessToken } from './auth';

// Blok "Alat interaktif" (ADR 0026). Situs Demo A: modul `tools` menyala; Demo B: mati.

test.describe('Blok alat interaktif', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('atur kalkulator, aturan isian dicek, tampil di pratinjau', async ({ page }, info) => {
    const slug = `uji-alat-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-a/pages');
    await page.getByLabel('Judul').fill('Uji alat');
    await page.getByLabel('Alamat (slug)').fill(slug);
    await page.getByRole('button', { name: 'Buat halaman (draf)' }).click();
    await expect(page.getByTestId('page-state')).toBeVisible();
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    await page.getByLabel('Tambah blok').selectOption({ label: 'Alat interaktif' });
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    const tool = page.locator('[data-block-type="tool"]');
    await expect(tool.getByLabel('Jenis alat')).toHaveValue('loan_calculator');
    // Modul menyala di Situs Demo A: tidak ada peringatan.
    await expect(tool.getByRole('note')).toHaveCount(0);
    await tool.getByLabel(/^Judul/).fill('Simulasi cicilan');
    await tool.getByLabel('Bunga per tahun (%)').fill('7.25');
    await tool.getByLabel('Pinjaman maksimum').fill('10000000');

    // Pinjaman awal (50 juta) > maksimum → ditolak dengan pesan jelas.
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Belum tersimpan' })).toBeVisible();
    await expect(tool).toContainText('Jumlah awal harus di antara minimum dan maksimum');

    await tool.getByLabel('Pinjaman awal yang ditampilkan').fill('5000000');
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Draf tersimpan' })).toBeVisible();

    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Pratinjau' }).click();
    const preview = await popupPromise;
    await preview.waitForLoadState();
    await expect(preview.getByRole('heading', { name: 'Simulasi cicilan' })).toBeVisible();
    await expect(preview.getByTestId('loan-calculator')).toBeVisible();
    // Bunga tidak boleh diubah pengunjung (bawaan): tampil sebagai teks.
    await expect(preview.getByTestId('loan-calculator')).toContainText('7,25%');
    await expect(preview.getByRole('spinbutton', { name: 'Bunga per tahun (%)' })).toHaveCount(0);
    await preview.close();
  });

  test('modul alat mati: editor memberi tahu cara menyalakan', async ({ page }) => {
    await page.goto('/sites/demo-b/pages/demo-b-page-home');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await page.getByLabel('Tambah blok').selectOption({ label: 'Alat interaktif' });
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    await expect(page.locator('[data-block-type="tool"]').last().getByRole('note')).toContainText(
      'Pengaturan → Modul',
    );
  });
});
