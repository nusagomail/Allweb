import { createSite, forSite, media, newId, products, type Db, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  addVariant,
  createProduct,
  deleteProduct,
  deleteProductTranslation,
  deleteVariant,
  getProduct,
  getProductForEditor,
  listProductsForAdmin,
  moveItem,
  moveVariant,
  parseWholeNumber,
  publishProduct,
  saveProductTranslation,
  setProductImages,
  unpublishProduct,
  updateProductSettings,
  updateVariant,
} from '../src';

const NOW = new Date(Date.UTC(2026, 11, 6, 3));
const LATER = new Date(NOW.getTime() + 86_400_000);

let db: Db;
let dispose: () => Promise<void>;
let a: SiteScope;
let b: SiteScope;

async function image(scope: SiteScope, mime = 'image/webp') {
  const id = newId();
  await scope.insert(media, { id, r2Key: `x/${id}`, mime, size: 1 });
  return id;
}

async function newProduct(scope: SiteScope, slug: string, price: unknown = '150.000') {
  const r = await createProduct(scope, { name: `Produk ${slug}`, slug, price, locale: 'id' });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value.id;
}

beforeAll(async () => {
  ({ db, dispose } = await createTestDb());
  a = forSite(db, (await createSite(db, { slug: 'admin-a', name: 'A', status: 'active' })).id);
  b = forSite(db, (await createSite(db, { slug: 'admin-b', name: 'B', status: 'active' })).id);
});
afterAll(async () => {
  await dispose();
});

describe('angka dari form', () => {
  it('menerima pemisah ribuan & "Rp", menolak huruf/desimal', () => {
    expect(parseWholeNumber('150.000')).toBe(150_000);
    expect(parseWholeNumber('Rp 1,250,000')).toBe(1_250_000);
    expect(parseWholeNumber(' 0 ')).toBe(0);
    expect(parseWholeNumber('')).toBeNull();
    expect(parseWholeNumber(undefined)).toBeNull();
    expect(parseWholeNumber('12a')).toBe('invalid');
    expect(parseWholeNumber('-5')).toBe('invalid');
    expect(parseWholeNumber(1.5)).toBe('invalid');
    expect(parseWholeNumber('1,5')).toBe('invalid');
    expect(parseWholeNumber('Rp150000')).toBe(150_000);
  });

  it('geser urutan', () => {
    expect(moveItem(['a', 'b', 'c'], 'b', 'up')).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 'c', 'down')).toBeNull();
    expect(moveItem(['a'], 'x', 'up')).toBeNull();
  });
});

describe('buat & daftar produk', () => {
  it('produk baru = draf + satu pilihan; slug unik per situs; validasi', async () => {
    const id = await newProduct(a, 'kaos');
    const data = await getProductForEditor(a, id, NOW);
    expect(data?.state).toBe('draft');
    expect(data?.variants.map((v) => [v.price, v.stock, v.active])).toEqual([
      [150_000, null, true],
    ]);
    expect(data?.translations.id?.name).toBe('Produk kaos');

    const dup = await createProduct(a, { name: 'X', slug: 'kaos', price: '1', locale: 'id' });
    expect(dup.ok).toBe(false);
    // Situs lain boleh memakai slug yang sama.
    await newProduct(b, 'kaos');
    const bad = await createProduct(a, {
      name: '',
      slug: 'Kaos Biru',
      price: 'gratis',
      locale: 'id',
    });
    expect(bad.ok ? [] : bad.issues.map((i) => i.path).sort()).toEqual(['name', 'price', 'slug']);
  });

  it('daftar admin hanya berisi produk situs ini', async () => {
    const rows = await listProductsForAdmin(a, NOW);
    expect(rows.map((r) => r.slug)).toEqual(['kaos']);
    expect(rows[0]).toMatchObject({
      state: 'draft',
      minPrice: 150_000,
      stock: null,
      available: true,
    });
    expect(await getProductForEditor(b, rows[0]?.id ?? '', NOW)).toBeNull();
  });
});

describe('isi, pilihan, stok', () => {
  it('terjemahan: simpan, deskripsi lama tetap bila tidak dikirim, bahasa terakhir dilindungi', async () => {
    const id = await newProduct(a, 'kopi');
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Enak' }] }],
    };
    expect(
      (await saveProductTranslation(a, id, 'id', { name: 'Kopi', summary: '', description: doc }))
        .ok,
    ).toBe(true);
    expect((await saveProductTranslation(a, id, 'id', { name: 'Kopi Pesisir' })).ok).toBe(true);
    let data = await getProductForEditor(a, id, NOW);
    expect(data?.translations.id).toMatchObject({
      name: 'Kopi Pesisir',
      summary: null,
      description: doc,
    });

    expect((await saveProductTranslation(a, id, 'en', { name: 'Coffee' })).ok).toBe(true);
    expect((await deleteProductTranslation(a, id, 'en')).ok).toBe(true);
    expect((await deleteProductTranslation(a, id, 'id')).ok).toBe(false);
    const bad = await saveProductTranslation(a, id, 'id', { name: 'x\ny' });
    expect(bad.ok).toBe(false);
    data = await getProductForEditor(a, id, NOW);
    expect(Object.keys(data?.translations ?? {})).toEqual(['id']);
  });

  it('pilihan: tambah, ubah (nama per bahasa), harga coret, SKU unik, hapus, geser', async () => {
    const id = await newProduct(a, 'tas');
    const [first] = (await getProductForEditor(a, id, NOW))?.variants ?? [];
    if (!first) throw new Error('tanpa varian');
    const s = await updateVariant(a, id, first.id, 'id', {
      name: 'Kecil',
      sku: 'TAS-S',
      price: '90.000',
      compareAtPrice: '',
      stock: '4',
      active: 'on',
    });
    expect(s.ok).toBe(true);
    await updateVariant(a, id, first.id, 'en', {
      name: 'Small',
      sku: 'TAS-S',
      price: '90000',
      stock: '4',
      active: 'on',
    });
    const l = await addVariant(a, id, 'id', {
      name: 'Besar',
      price: '120000',
      compareAtPrice: '150000',
      stock: '',
      active: 'on',
    });
    expect(l.ok).toBe(true);

    expect((await addVariant(a, id, 'id', { price: '1', sku: 'TAS-S', active: 'on' })).ok).toBe(
      false,
    );
    const cheap = await addVariant(a, id, 'id', {
      price: '100',
      compareAtPrice: '100',
      active: 'on',
    });
    expect(cheap.ok ? null : cheap.issues[0]?.path).toBe('compareAtPrice');
    expect((await addVariant(a, id, 'id', { price: '1', stock: '1,5' })).ok).toBe(false);

    let data = await getProductForEditor(a, id, NOW);
    expect(data?.variants.map((v) => [v.name, v.sku, v.stock])).toEqual([
      [{ id: 'Kecil', en: 'Small' }, 'TAS-S', 4],
      [{ id: 'Besar' }, null, null],
    ]);

    if (!l.ok) throw new Error('gagal');
    expect(await moveVariant(a, id, l.value.id, 'up')).toBe(true);
    expect(await moveVariant(a, id, l.value.id, 'up')).toBe(false);
    data = await getProductForEditor(a, id, NOW);
    expect(data?.variants.map((v) => v.sku)).toEqual([null, 'TAS-S']);

    expect((await deleteVariant(a, id, first.id)).ok).toBe(true);
    expect((await deleteVariant(a, id, l.value.id)).ok).toBe(false); // pilihan terakhir
    // Varian situs lain tidak bisa disentuh.
    expect((await updateVariant(b, id, l.value.id, 'id', { price: '1', active: 'on' })).ok).toBe(
      false,
    );
  });

  it('foto: urut, hanya gambar milik situs ini, file media tetap ada saat produk dihapus', async () => {
    const id = await newProduct(a, 'foto');
    const [img1, img2, video, other] = [
      await image(a),
      await image(a),
      await image(a, 'video/mp4'),
      await image(b),
    ];
    expect((await setProductImages(a, id, [img2, img1, img2])).ok).toBe(true);
    expect((await getProductForEditor(a, id, NOW))?.mediaIds).toEqual([img2, img1]);
    expect((await setProductImages(a, id, [video])).ok).toBe(false);
    expect((await setProductImages(a, id, [other])).ok).toBe(false);
    expect((await deleteProduct(a, id))?.slug).toBe('foto');
    expect(await a.count(media)).toBe(3);
  });
});

describe('terbit, jadwal, sembunyikan, alamat', () => {
  it('terbit sekarang → tampil di toko; sembunyikan → hilang; alamat terkunci', async () => {
    const id = await newProduct(a, 'sandal');
    expect((await updateProductSettings(a, id, { slug: 'sandal-jepit', position: '3' })).ok).toBe(
      true,
    );
    expect((await publishProduct(a, id, { mode: 'now' }, NOW)).ok).toBe(true);
    expect((await publishProduct(a, id, { mode: 'now' }, NOW)).ok).toBe(false);
    expect(await getProduct(a, { slug: 'sandal-jepit', locale: 'id', now: NOW })).not.toBeNull();

    const locked = await updateProductSettings(a, id, { slug: 'sandal-baru', position: '' });
    expect(locked.ok).toBe(false);
    expect((await unpublishProduct(a, id)).ok).toBe(true);
    expect(await getProduct(a, { slug: 'sandal-jepit', locale: 'id', now: NOW })).toBeNull();
    expect((await updateProductSettings(a, id, { slug: 'sandal-baru', position: '' })).ok).toBe(
      false,
    );
  });

  it('jadwal: harus di masa depan, tampil saat waktunya; syarat pilihan aktif', async () => {
    const id = await newProduct(a, 'topi');
    expect((await publishProduct(a, id, { mode: 'schedule', at: NOW }, NOW)).ok).toBe(false);
    expect((await publishProduct(a, id, { mode: 'schedule', at: LATER }, NOW)).ok).toBe(true);
    const rows = await listProductsForAdmin(a, NOW);
    expect(rows.find((r) => r.id === id)?.state).toBe('scheduled');
    expect(await getProduct(a, { slug: 'topi', locale: 'id', now: NOW })).toBeNull();
    expect(await getProduct(a, { slug: 'topi', locale: 'id', now: LATER })).not.toBeNull();

    const off = await newProduct(a, 'mati');
    const [v] = (await getProductForEditor(a, off, NOW))?.variants ?? [];
    await updateVariant(a, off, v?.id ?? '', 'id', { price: '1' }); // active tidak dicentang
    expect((await publishProduct(a, off, { mode: 'now' }, NOW)).ok).toBe(false);
  });

  it('hapus produk hanya di situs sendiri', async () => {
    const id = await newProduct(a, 'hapus');
    expect(await deleteProduct(b, id)).toBeNull();
    expect(await deleteProduct(a, id)).not.toBeNull();
    expect(await a.findFirst(products, eq(products.id, id))).toBeNull();
  });
});
