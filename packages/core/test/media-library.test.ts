import {
  createSite,
  forSite,
  pageTranslations,
  pages,
  productMedia,
  products,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  deleteMedia,
  listMediaFolders,
  listMediaLibrary,
  mediaNameFromFile,
  mediaUsage,
  updateMedia,
  uploadMedia,
  type MediaStore,
} from '../src';

// ---- Gambar uji minimal (header saja; cukup untuk sniffing) ----
const png = (w: number, h: number) => {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const webp = (w: number, h: number) => {
  const b = new Uint8Array(64);
  const enc = (s: string, at: number) => {
    b.set(
      Array.from(s, (c) => c.charCodeAt(0)),
      at,
    );
  };
  enc('RIFF', 0);
  enc('WEBP', 8);
  enc('VP8X', 12);
  const put24 = (v: number, at: number) => {
    b.set([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff], at);
  };
  put24(w - 1, 24);
  put24(h - 1, 27);
  return b;
};
const svg = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>',
);

function memoryStore() {
  const files = new Map<string, string | undefined>();
  const store: MediaStore = {
    put(key, _value, options) {
      files.set(key, options?.httpMetadata?.contentType);
      return Promise.resolve();
    },
    delete(keys) {
      for (const k of [keys].flat()) files.delete(k);
      return Promise.resolve();
    },
  };
  return { store, files };
}

let t: Awaited<ReturnType<typeof createTestDb>>;
let a: SiteScope;
let b: SiteScope;
beforeEach(async () => {
  t = await createTestDb();
  a = forSite(t.db, (await createSite(t.db, { slug: 'situs-a', name: 'A', status: 'active' })).id);
  b = forSite(t.db, (await createSite(t.db, { slug: 'situs-b', name: 'B', status: 'active' })).id);
});
afterEach(async () => {
  await t.dispose();
});

describe('unggah media', () => {
  it('foto + versi WebP: tersimpan di R2 dengan kunci milik situs, ukuran dibaca dari file', async () => {
    const { store, files } = memoryStore();
    const res = await uploadMedia(a, store, {
      original: { name: 'C:\\foto\\Toko Depan.png', bytes: png(2000, 1000) },
      variants: [
        { name: '960.webp', bytes: webp(960, 480) },
        { name: '480.webp', bytes: webp(480, 240) },
      ],
      folder: 'Toko',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const m = res.value;
    expect(m).toMatchObject({
      name: 'Toko Depan.png',
      mime: 'image/png',
      width: 2000,
      height: 1000,
      folder: 'toko',
    });
    expect(m.r2Key).toBe(`${a.siteId}/m/${m.id}/original.png`);
    expect(m.variants.map((v) => v.width)).toEqual([480, 960]);
    expect([...files.entries()].sort()).toEqual(
      [
        [m.r2Key, 'image/png'],
        [`${a.siteId}/m/${m.id}/480.webp`, 'image/webp'],
        [`${a.siteId}/m/${m.id}/960.webp`, 'image/webp'],
      ].sort(),
    );
  });

  it('SVG tanpa versi ukuran; ukuran dari browser dipakai bila header tidak memuatnya', async () => {
    const { store } = memoryStore();
    const res = await uploadMedia(a, store, {
      original: { name: 'logo.svg', bytes: svg },
      variants: [],
      width: 120,
      height: 40,
    });
    expect(res.ok && res.value).toMatchObject({ mime: 'image/svg+xml', width: 120, height: 40 });
  });

  it('menolak file palsu, versi tidak wajar, dan folder aneh, tanpa menulis ke R2', async () => {
    const { store, files } = memoryStore();
    const cases = [
      {
        original: { name: 'x.png', bytes: new TextEncoder().encode('<html>bukan gambar</html>') },
        variants: [],
      },
      { original: { name: 'x.png', bytes: new Uint8Array() }, variants: [] },
      {
        original: { name: 'x.png', bytes: png(100, 100) },
        variants: [{ name: 'v', bytes: png(50, 50) }],
      },
      {
        original: { name: 'x.png', bytes: png(100, 100) },
        variants: [{ name: 'v', bytes: webp(200, 200) }],
      },
      {
        original: { name: 'x.png', bytes: png(200, 100) },
        variants: [{ name: 'v', bytes: webp(100, 100) }],
      },
      { original: { name: 'x.svg', bytes: svg }, variants: [{ name: 'v', bytes: webp(10, 10) }] },
      { original: { name: 'x.png', bytes: png(10, 10) }, variants: [], folder: '../rahasia' },
    ];
    for (const input of cases) {
      const res = await uploadMedia(a, store, input);
      expect(res.ok, JSON.stringify(input.original.name)).toBe(false);
    }
    expect(files.size).toBe(0);
    expect((await listMediaLibrary(a)).total).toBe(0);
  });

  it('nama dari file: tanpa path dan karakter kontrol', () => {
    expect(mediaNameFromFile('/tmp/a/b.jpg')).toBe('b.jpg');
    expect(mediaNameFromFile('\u0000\u0007')).toBe('gambar');
  });
});

describe('daftar, cari, folder, ubah', () => {
  async function seed() {
    const { store } = memoryStore();
    const up = async (name: string, folder: string) => {
      const res = await uploadMedia(a, store, {
        original: { name, bytes: png(10, 10) },
        variants: [],
        folder,
      });
      if (!res.ok) throw new Error('seed gagal');
      return res.value;
    };
    return {
      sepatu: await up('sepatu-merah.png', 'produk'),
      tas: await up('tas.png', 'produk/tas'),
      logo: await up('logo.png', ''),
      store,
    };
  }

  it('cari di nama & alt (tanpa membedakan huruf besar), filter folder, hanya situs sendiri', async () => {
    const { sepatu, tas } = await seed();
    await updateMedia(a, tas.id, {
      name: 'tas.png',
      folder: 'produk/tas',
      alt: { id: 'Tas kulit cokelat' },
      focalX: 50,
      focalY: 50,
    });
    expect((await listMediaLibrary(a, { q: 'SEPATU' })).items.map((m) => m.id)).toEqual([
      sepatu.id,
    ]);
    expect((await listMediaLibrary(a, { q: 'kulit' })).items.map((m) => m.id)).toEqual([tas.id]);
    expect((await listMediaLibrary(a, { q: '%' })).total).toBe(0);
    expect((await listMediaLibrary(a, { folder: 'produk' })).total).toBe(1);
    expect((await listMediaLibrary(a, { folder: '' })).total).toBe(1);
    expect(await listMediaFolders(a)).toEqual(['produk', 'produk/tas']);
    expect((await listMediaLibrary(b)).total).toBe(0);
  });

  it('ubah alt per bahasa (kosong dihapus) dan titik fokus; situs lain tidak bisa mengubah', async () => {
    const { logo } = await seed();
    const res = await updateMedia(a, logo.id, {
      name: 'Logo utama',
      folder: 'merek',
      alt: { id: 'Logo toko', en: ' ' },
      focalX: 20,
      focalY: 80,
    });
    expect(res.ok && res.value).toMatchObject({
      name: 'Logo utama',
      folder: 'merek',
      alt: { id: 'Logo toko' },
      focalX: 20,
      focalY: 80,
    });
    const other = await updateMedia(b, logo.id, {
      name: 'x',
      folder: '',
      alt: {},
      focalX: 0,
      focalY: 0,
    });
    expect(other.ok).toBe(false);
  });
});

describe('hapus aman', () => {
  it('ditolak bila dipakai blok halaman atau logo; dihapus beserta file R2 bila tidak', async () => {
    const { store, files } = memoryStore();
    const up = await uploadMedia(a, store, {
      original: { name: 'x.png', bytes: png(1000, 500) },
      variants: [{ name: 'v', bytes: webp(480, 240) }],
    });
    if (!up.ok) throw new Error('unggah gagal');
    const id = up.value.id;

    const [page] = await a.insert(pages, { id: crypto.randomUUID(), slug: 'home' });
    if (!page) throw new Error('page');
    await a.insert(pageTranslations, {
      pageId: page.id,
      locale: 'id',
      title: 'Beranda',
      blocks: [{ type: 'image', id: 'b1', v: 1, data: { image: { mediaId: id } } }],
    });
    expect(await mediaUsage(a, id)).toEqual(['Blok halaman terbit (1)']);
    const blocked = await deleteMedia(a, store, id);
    expect(blocked).toEqual({ ok: false, usage: ['Blok halaman terbit (1)'] });
    expect(files.size).toBe(2);

    await a.delete(pageTranslations);
    // Foto produk toko juga dihitung (ADR 0034).
    const productId = crypto.randomUUID();
    await a.insert(products, { id: productId, slug: 'kaos' });
    await a.insert(productMedia, { productId, mediaId: id });
    expect(await mediaUsage(a, id)).toEqual(['Foto produk (1)']);
    await a.delete(products);
    expect(await mediaUsage(a, id, { seo: { organization: { logoMediaId: id } } })).toEqual([
      'Pengaturan situs (logo)',
    ]);

    expect(await deleteMedia(b, store, id), 'situs lain').toBeNull();
    const done = await deleteMedia(a, store, id);
    expect(done?.ok).toBe(true);
    expect(files.size).toBe(0);
    expect((await listMediaLibrary(a)).total).toBe(0);
  });
});
