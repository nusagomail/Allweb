import { expect, test } from '@playwright/test';

// Modul alat interaktif (ADR 0026): kalkulator cicilan di beranda Situs Demo A (modul `tools`
// menyala). Demo: Rp100 juta, 24 bulan, bunga 9,5% anuitas, bunga boleh diubah pengunjung.

const B = 'http://situs-b.localhost:4329/';

test.describe('Alat interaktif: kalkulator cicilan', () => {
  test('hasil awal sudah dirender server (tanpa JS)', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    const calc = page.getByTestId('loan-calculator');
    await expect(calc).toBeVisible();
    await expect(page.getByTestId('loan-monthly')).toHaveText(/4\.591\.449/);
    await expect(calc.getByLabel('Jumlah pinjaman').first()).toHaveValue('100000000');
    await context.close();
  });

  test('mengubah jumlah, jangka waktu, dan bunga memperbarui hasil', async ({ page }) => {
    await page.goto('/');
    const calc = page.getByTestId('loan-calculator');
    await calc.scrollIntoViewIfNeeded();
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    const amount = calc.getByRole('spinbutton', { name: 'Jumlah pinjaman' });
    await amount.fill('200000000');
    await expect(page.getByTestId('loan-monthly')).toHaveText(/9\.182\.899/);
    await expect(page.getByTestId('loan-amount-text')).toHaveText(/200\.000\.000/);

    await amount.fill('100000000');
    await calc.getByLabel('Jangka waktu').selectOption('36');
    await expect(page.getByTestId('loan-monthly')).toHaveText(/3\.203\.295/);

    await calc.getByLabel('Jangka waktu').selectOption('24');
    await calc.getByLabel('Bunga per tahun (%)').fill('12');
    await expect(page.getByTestId('loan-monthly')).toHaveText(/4\.707\.347/);

    // Di luar batas → pesan jelas, tanpa angka.
    await amount.fill('5');
    await expect(page.getByTestId('loan-result').getByRole('alert')).toContainText(
      'Masukkan jumlah pinjaman antara',
    );
    await expect(page.getByTestId('loan-monthly')).toHaveCount(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('bahasa Inggris memakai teks & format angka Inggris', async ({ page }) => {
    await page.goto('/en/');
    await expect(
      page.getByTestId('loan-calculator').getByText('Loan amount').first(),
    ).toBeVisible();
    await expect(page.getByTestId('loan-monthly')).toHaveText(/IDR\s?4,591,449/);
  });

  test('situs dengan modul alat mati tidak menampilkan kalkulator', async ({ page }) => {
    await page.goto(B);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.getByTestId('loan-calculator')).toHaveCount(0);
  });
});
