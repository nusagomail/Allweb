import {
  createSite,
  forSite,
  media,
  newId,
  productMedia,
  products,
  productTranslations,
  productVariants,
  type Db,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  formatPrice,
  getProduct,
  isAvailable,
  listProducts,
  listProductsForSitemap,
  matchShopRoute,
  nextScheduledProduct,
  priceRange,
  readShopSettings,
  shopModuleEnabled,
  shopPath,
  variantName,
} from '../src';

const NOW = new Date(Date.UTC(2026, 11, 6));
const PAST = new Date(Date.UTC(2026, 0, 1));
const FUTURE = new Date(Date.UTC(2027, 0, 1));

let db: Db;
let dispose: () => Promise<void>;
let a: SiteScope;
let b: SiteScope;

type VariantInput = Partial<typeof productVariants.$inferInsert> & { price: number };

async function addProduct(
  scope: SiteScope,
  input: {
    slug: string;
    position?: number;
    status?: 'draft' | 'published';
    publishedAt?: Date | null;
    names?: Partial<Record<'id' | 'en', string>>;
    variants?: VariantInput[];
    images?: number;
  },
) {
  const id = newId();
  await scope.insert(products, {
    id,
    slug: input.slug,
    position: input.position ?? 0,
    status: input.status ?? 'published',
    publishedAt: input.publishedAt === undefined ? PAST : input.publishedAt,
  });
  for (const [locale, name] of Object.entries(input.names ?? { id: input.slug })) {
    await scope.insert(productTranslations, {
      productId: id,
      locale: locale as 'id' | 'en',
      name,
      summary: `Ringkasan ${name}`,
    });
  }
  for (const [i, v] of (input.variants ?? [{ price: 10_000 }]).entries()) {
    await scope.insert(productVariants, { id: newId(), productId: id, position: i, ...v });
  }
  for (let i = 0; i < (input.images ?? 0); i++) {
    const mediaId = newId();
    await scope.insert(media, { id: mediaId, r2Key: `x/${mediaId}`, mime: 'image/webp', size: 1 });
    await scope.insert(productMedia, { productId: id, mediaId, position: i });
  }
  return id;
}

beforeAll(async () => {
  ({ db, dispose } = await createTestDb());
  a = forSite(db, (await createSite(db, { slug: 'toko-a', name: 'A', status: 'active' })).id);
  b = forSite(db, (await createSite(db, { slug: 'toko-b', name: 'B', status: 'active' })).id);

  await addProduct(a, {
    slug: 'kaos',
    position: 1,
    names: { id: 'Kaos Pantai', en: 'Beach Tee' },
    images: 2,
    variants: [
      { price: 120_000, name: { id: 'S', en: 'S' }, sku: 'KAOS-S', stock: 0 },
      { price: 150_000, name: { id: 'L' }, sku: 'KAOS-L', stock: 3, compareAtPrice: 180_000 },
      { price: 99_000, name: { id: 'Lama' }, active: false },
    ],
  });
  await addProduct(a, { slug: 'kopi', position: 0, names: { id: 'Kopi Pesisir' } });
  await addProduct(a, { slug: 'draf', status: 'draft' });
  await addProduct(a, { slug: 'terjadwal', publishedAt: FUTURE });
  await addProduct(a, { slug: 'tanpa-varian-aktif', variants: [{ price: 1, active: false }] });
  await addProduct(a, { slug: 'habis', position: 5, variants: [{ price: 5_000, stock: 0 }] });
  await addProduct(b, { slug: 'kaos', names: { id: 'Kaos Situs B' } });
});
afterAll(async () => {
  await dispose();
});

describe('route toko', () => {
  it('mengenali katalog, paginasi, & detail; menolak yang lain', () => {
    expect(matchShopRoute('/shop')).toEqual({ kind: 'index', page: 1 });
    expect(matchShopRoute('/shop/page/2')).toEqual({ kind: 'index', page: 2 });
    expect(matchShopRoute('/shop/kaos-biru')).toEqual({ kind: 'product', slug: 'kaos-biru' });
    for (const p of [
      '/shop/page/1',
      '/shop/page/01',
      '/shop/',
      '/shop/Kaos',
      '/shop/a/b',
      '/toko',
      '/shop/page',
    ])
      expect(matchShopRoute(p)).toBeNull();
    expect(shopPath({ kind: 'index', page: 1 })).toBe('/shop');
    expect(shopPath({ kind: 'index', page: 3 })).toBe('/shop/page/3');
    expect(shopPath({ kind: 'product', slug: 'kopi' })).toBe('/shop/kopi');
  });
});

describe('katalog (selalu per situs)', () => {
  it('hanya produk terbit, sudah waktunya, berterjemahan, & punya varian aktif', async () => {
    const { items, total } = await listProducts(a, { locale: 'id', now: NOW, limit: 10 });
    expect(items.map((p) => p.slug)).toEqual(['kopi', 'kaos', 'habis']);
    expect(total).toBe(3);
    // Bahasa Inggris: hanya yang punya terjemahan en.
    const en = await listProducts(a, { locale: 'en', now: NOW, limit: 10 });
    expect(en.items.map((p) => [p.slug, p.name])).toEqual([['kaos', 'Beach Tee']]);
    // Situs B tidak melihat produk situs A.
    const fromB = await listProducts(b, { locale: 'id', now: NOW, limit: 10 });
    expect(fromB.items.map((p) => p.name)).toEqual(['Kaos Situs B']);
  });

  it('kisaran harga & ketersediaan dari varian aktif saja', async () => {
    const { items } = await listProducts(a, { locale: 'id', now: NOW, limit: 10 });
    const kaos = items.find((p) => p.slug === 'kaos');
    expect(kaos?.price).toEqual({ min: 120_000, max: 150_000, compareAt: null });
    expect(kaos?.available).toBe(true);
    expect(kaos?.imageId).toBeTruthy();
    expect(items.find((p) => p.slug === 'habis')?.available).toBe(false);
  });

  it('paginasi', async () => {
    const page2 = await listProducts(a, { locale: 'id', now: NOW, limit: 2, offset: 2 });
    expect(page2.items.map((p) => p.slug)).toEqual(['habis']);
    expect(page2.total).toBe(3);
  });
});

describe('detail produk', () => {
  it('varian aktif berurutan, nama per bahasa, gambar berurutan, bahasa tersedia', async () => {
    const p = await getProduct(a, { slug: 'kaos', locale: 'en', now: NOW });
    expect(p?.name).toBe('Beach Tee');
    expect(p?.locales.sort()).toEqual(['en', 'id']);
    expect(p?.imageIds).toHaveLength(2);
    expect(p?.variants.map((v) => [v.name, v.sku, v.available])).toEqual([
      ['S', 'KAOS-S', false],
      ['L', 'KAOS-L', true], // jatuh ke nama bahasa Indonesia
    ]);
  });

  it('tidak tampil: draf, terjadwal, situs lain, tanpa terjemahan', async () => {
    const get = (scope: SiteScope, slug: string, locale: 'id' | 'en' = 'id') =>
      getProduct(scope, { slug, locale, now: NOW });
    expect(await get(a, 'draf')).toBeNull();
    expect(await get(a, 'terjadwal')).toBeNull();
    expect(await get(a, 'tanpa-varian-aktif')).toBeNull();
    expect(await get(a, 'kopi', 'en')).toBeNull();
    expect((await get(b, 'kaos'))?.name).toBe('Kaos Situs B');
    expect(await getProduct(a, { slug: 'terjadwal', locale: 'id', now: FUTURE })).not.toBeNull();
  });

  it('sitemap & jadwal berikutnya', async () => {
    const rows = await listProductsForSitemap(a, NOW);
    expect(rows.map((r) => [r.slug, r.locales.sort().join()])).toEqual([
      ['kopi', 'id'],
      ['kaos', 'en,id'],
      ['habis', 'id'],
    ]);
    expect(await nextScheduledProduct(a, NOW)).toEqual(FUTURE);
    expect(await nextScheduledProduct(b, NOW)).toBeNull();
  });

  it('stok berubah langsung terlihat', async () => {
    await a.update(productVariants, { stock: 2 }, eq(productVariants.sku, 'KAOS-S'));
    const p = await getProduct(a, { slug: 'kaos', locale: 'id', now: NOW });
    expect(p?.variants[0]?.available).toBe(true);
  });
});

describe('harga, stok, pengaturan', () => {
  it('format rupiah tanpa desimal', () => {
    expect(formatPrice(150_000, 'IDR', 'id')).toBe('Rp 150.000');
    expect(formatPrice(150_000, 'IDR', 'en')).toBe('IDR 150,000');
  });

  it('ketersediaan & kisaran harga', () => {
    expect(isAvailable({ active: true, stock: null })).toBe(true);
    expect(isAvailable({ active: true, stock: 0 })).toBe(false);
    expect(isAvailable({ active: false, stock: 5 })).toBe(false);
    expect(
      priceRange([
        { price: 100, compareAtPrice: 150 },
        { price: 80, compareAtPrice: 120 },
      ]),
    ).toEqual({ min: 80, max: 100, compareAt: 120 });
  });

  it('nama varian & pengaturan rusak tidak membuat error', () => {
    expect(variantName({ en: 'Red' }, 'id')).toBe('Red');
    expect(variantName({}, 'id')).toBeNull();
    expect(variantName('rusak', 'id')).toBeNull();
    expect(readShopSettings({ shop: { currency: 'USD' } })).toEqual({ currency: 'IDR' });
    expect(readShopSettings(null)).toEqual({ currency: 'IDR' });
    expect(shopModuleEnabled({ modules: { shop: true } })).toBe(true);
    expect(shopModuleEnabled({ modules: {} })).toBe(false);
  });
});
