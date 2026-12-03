import { expect, test } from '@playwright/test';

// Seed lokal: packages/db/seed/local.sql. Browser mengarahkan *.localhost ke mesin sendiri.
const PORT = 4329;
const at = (host: string, path = '/') => `http://${host}:${String(PORT)}${path}`;

test.describe('Multi-tenant (hostname → situs)', () => {
  test('hostname lain menampilkan situs lain', async ({ page }) => {
    await page.goto(at('situs-b.localhost'));
    await expect(page.getByTestId('site-name')).toHaveText('Situs Demo B');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('www dialihkan permanen ke versi tanpa www', async ({ page }) => {
    const res = await page.goto(at('www.situs-b.localhost', '/?y=1'));
    expect(page.url()).toBe(at('situs-b.localhost', '/?y=1'));
    const hop = await res?.request().redirectedFrom()?.response();
    expect(hop?.status()).toBe(301);
    await expect(page.getByTestId('site-name')).toHaveText('Situs Demo B');
  });

  // Hostname berupa IP ditolak oleh decideHost (lihat tes unit @allweb/core).
  for (const host of ['asing.localhost', 'draft.localhost']) {
    test(`${host} → 404 generik`, async ({ page }) => {
      const res = await page.goto(at(host));
      expect(res?.status()).toBe(404);
      await expect(page.getByText('Situs tidak ditemukan')).toBeVisible();
      await expect(page.getByText('Situs Demo')).toHaveCount(0);
    });
  }
});
