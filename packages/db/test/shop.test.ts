import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  createSite,
  forSite,
  media,
  newId,
  productMedia,
  products,
  productTranslations,
  productVariants,
  type SiteId,
} from '../src';
import { createTestDb } from './helpers';

let t: Awaited<ReturnType<typeof createTestDb>>;
let A: SiteId;
let B: SiteId;

beforeEach(async () => {
  t = await createTestDb();
  A = (await createSite(t.db, { slug: 'situs-a', name: 'A', status: 'active' })).id;
  B = (await createSite(t.db, { slug: 'situs-b', name: 'B', status: 'active' })).id;
});
afterEach(async () => {
  await t.dispose();
});

async function product(site: SiteId, slug = 'kaos') {
  const id = newId();
  await forSite(t.db, site).insert(products, { id, slug });
  return id;
}

async function image(site: SiteId) {
  const id = newId();
  await forSite(t.db, site).insert(media, {
    id,
    r2Key: `${site}/${id}.webp`,
    mime: 'image/webp',
    size: 1,
  });
  return id;
}

describe('toko: data produk (ADR 0034)', () => {
  it('varian, terjemahan, & gambar tidak bisa menempel ke produk/media situs lain', async () => {
    const pA = await product(A);
    const imgB = await image(B);
    const b = forSite(t.db, B);
    await expect(
      b.insert(productVariants, { id: newId(), productId: pA, price: 1 }),
    ).rejects.toThrow();
    await expect(
      b.insert(productTranslations, { productId: pA, locale: 'id', name: 'x' }),
    ).rejects.toThrow();
    await expect(
      forSite(t.db, A).insert(productMedia, { productId: pA, mediaId: imgB }),
    ).rejects.toThrow();
  });

  it('aturan data: slug, harga, harga coret, stok, SKU unik per situs', async () => {
    const a = forSite(t.db, A);
    await expect(a.insert(products, { id: newId(), slug: 'Kaos Biru' })).rejects.toThrow();
    const p = await product(A);
    const v = (extra: Partial<typeof productVariants.$inferInsert>) =>
      a.insert(productVariants, { id: newId(), productId: p, price: 100_000, ...extra });
    await expect(v({ price: -1 })).rejects.toThrow();
    await expect(v({ compareAtPrice: 100_000 })).rejects.toThrow();
    await expect(v({ stock: -1 })).rejects.toThrow();
    await v({ sku: 'KAOS-M', compareAtPrice: 120_000, stock: 0 });
    await expect(v({ sku: 'KAOS-M' })).rejects.toThrow();
    // SKU sama di situs lain boleh; varian tanpa SKU boleh banyak.
    const pB = await product(B);
    await forSite(t.db, B).insert(productVariants, {
      id: newId(),
      productId: pB,
      price: 1,
      sku: 'KAOS-M',
    });
    await v({});
    await v({});
    expect(await a.count(productVariants)).toBe(3);
  });

  it('slug unik per situs, bukan global', async () => {
    await product(A, 'kopi');
    await product(B, 'kopi');
    await expect(product(A, 'kopi')).rejects.toThrow();
  });

  it('hapus produk menghapus varian, terjemahan, gambar; media dipakai tidak bisa dihapus', async () => {
    const a = forSite(t.db, A);
    const p = await product(A);
    const img = await image(A);
    await a.insert(productVariants, { id: newId(), productId: p, price: 5 });
    await a.insert(productTranslations, { productId: p, locale: 'id', name: 'Kaos' });
    await a.insert(productMedia, { productId: p, mediaId: img });
    await expect(a.delete(media, eq(media.id, img))).rejects.toThrow();
    await a.delete(products, eq(products.id, p));
    expect(await a.count(productVariants)).toBe(0);
    expect(await a.count(productTranslations)).toBe(0);
    expect(await a.count(productMedia)).toBe(0);
    await a.delete(media, eq(media.id, img));
  });

  it('menghapus situs menghapus seluruh data toko', async () => {
    const a = forSite(t.db, A);
    const p = await product(A);
    await a.insert(productVariants, { id: newId(), productId: p, price: 5 });
    await a.insert(productMedia, { productId: p, mediaId: await image(A) });
    await t.d1.prepare('DELETE FROM sites WHERE id = ?').bind(A).run();
    expect(await a.count(products)).toBe(0);
    expect(await a.count(productVariants)).toBe(0);
  });
});
