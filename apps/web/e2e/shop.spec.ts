import { expect, test, type Page } from '@playwright/test';

// Data: packages/db/seed/content-local.sql (Demo A: modul toko aktif; Demo B: tanpa toko).
const B = 'http://situs-b.localhost:4329';

async function jsonLd(page: Page, type: string) {
  const all = await page.locator('script[type="application/ld+json"]').allTextContents();
  const found = all
    .map((t) => JSON.parse(t) as Record<string, unknown>)
    .find((d) => d['@type'] === type);
  return found ?? null;
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Toko: katalog & detail produk', () => {
  test('katalog: produk terbit saja, harga rupiah, stok habis ditandai', async ({ page }) => {
    const res = await page.goto('/shop');
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('Toko');
    const cards = page.getByTestId('product-list').getByTestId('product-card');
    await expect(cards).toHaveCount(3);
    await expect(page.getByTestId('product-list')).not.toContainText('Produk Draf');
    const kaos = cards.filter({ hasText: 'Kaos Pantai' });
    await expect(kaos.getByTestId('price')).toContainText('Rp 120.000');
    await expect(cards.filter({ hasText: 'Tas Anyaman' })).toContainText('Stok habis');
    await noHorizontalScroll(page);

    await kaos.getByRole('link', { name: 'Kaos Pantai' }).click();
    await expect(page).toHaveURL(/\/shop\/kaos-pantai$/);
  });

  test('detail: varian, stok, JSON-LD Product dengan AggregateOffer', async ({ page }) => {
    expect((await page.goto('/shop/kaos-pantai'))?.status()).toBe(200);
    await expect(page).toHaveTitle(/Kaos Pantai/);
    const product = page.getByTestId('product');
    await expect(product.locator('h1')).toHaveText('Kaos Pantai');
    const variants = page.getByTestId('variants');
    await expect(variants).toContainText('Ukuran S');
    await expect(variants).toContainText('Stok habis');
    await expect(variants).toContainText('Sisa 3');
    await expect(variants).toContainText('Rp 150.000');
    await noHorizontalScroll(page);

    const ld = await jsonLd(page, 'Product');
    expect(ld).toMatchObject({
      name: 'Kaos Pantai',
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'IDR',
        lowPrice: '120000',
        highPrice: '150000',
      },
    });
    expect(await jsonLd(page, 'BreadcrumbList')).not.toBeNull();

    await page.getByRole('link', { name: /Kembali ke toko/ }).click();
    await expect(page).toHaveURL(/\/shop$/);
  });

  test('produk satu varian: Offer tunggal dengan SKU', async ({ page }) => {
    await page.goto('/shop/kopi-pesisir');
    await expect(page.getByTestId('stock')).toHaveText(/Tersedia/);
    const ld = await jsonLd(page, 'Product');
    expect(ld).toMatchObject({
      sku: 'KOPI-250',
      offers: { '@type': 'Offer', price: '85000', availability: 'https://schema.org/InStock' },
    });
  });

  test('bahasa Inggris: hanya produk berterjemahan, harga format en', async ({ page }) => {
    expect((await page.goto('/en/shop'))?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('Shop');
    const cards = page.getByTestId('product-card');
    await expect(cards).toHaveCount(2);
    await expect(page.getByTestId('product-list')).toContainText('Beach Tee');
    await expect(page.getByTestId('product-list')).not.toContainText('Tas Anyaman');
    await expect(page.getByTestId('product-list')).toContainText('IDR 120,000');
    expect((await page.goto('/en/shop/tas-anyaman'))?.status()).toBe(404);
  });

  for (const path of [
    '/shop/produk-draf',
    '/shop/produk-terjadwal',
    '/shop/tidak-ada',
    '/shop/page/1',
  ]) {
    test(`${path} → 404`, async ({ page }) => {
      expect((await page.goto(path))?.status()).toBe(404);
    });
  }

  test('situs tanpa modul toko: /shop 404', async ({ page }) => {
    expect((await page.goto(`${B}/shop`))?.status()).toBe(404);
    expect((await page.goto(`${B}/shop/kaos-pantai`))?.status()).toBe(404);
  });

  test('sitemap memuat katalog & produk dengan hreflang', async ({ request }) => {
    const xml = await (await request.get('/sitemap-id.xml')).text();
    expect(xml).toContain('/shop</loc>');
    expect(xml).toContain('/shop/kaos-pantai</loc>');
    expect(xml).not.toContain('produk-draf');
    expect(xml).not.toContain('produk-terjadwal');
  });
});
