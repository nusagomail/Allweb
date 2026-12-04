import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  createSite,
  forSite,
  media,
  mediaFolderSchema,
  mediaUpdateSchema,
  mediaVariantSchema,
  newId,
  type SiteId,
} from '../src';
import { createTestDb } from './helpers';

let t: Awaited<ReturnType<typeof createTestDb>>;
let A: SiteId;

beforeEach(async () => {
  t = await createTestDb();
  A = (await createSite(t.db, { slug: 'situs-a', name: 'A', status: 'active' })).id;
});
afterEach(async () => {
  await t.dispose();
});

describe('media library: skema (migrasi 0004)', () => {
  it('kolom baru punya bawaan: nama kosong, fokus tengah, tanpa versi ukuran', async () => {
    const scope = forSite(t.db, A);
    const id = newId();
    await scope.insert(media, { id, r2Key: `${A}/x.png`, mime: 'image/png', size: 10 });
    const row = await scope.findFirst(media, eq(media.id, id));
    expect(row).toMatchObject({ name: '', focalX: 50, focalY: 50, variants: [] });
  });

  it('versi ukuran tersimpan sebagai JSON', async () => {
    const scope = forSite(t.db, A);
    const id = newId();
    const variants = [{ width: 480, height: 320, r2Key: `${A}/m/${id}/480.webp`, size: 1200 }];
    await scope.insert(media, {
      id,
      r2Key: `${A}/m/${id}/original.jpg`,
      mime: 'image/jpeg',
      size: 5000,
      name: 'foto.jpg',
      variants,
    });
    expect((await scope.findFirst(media, eq(media.id, id)))?.variants).toEqual(variants);
  });
});

describe('media library: validasi', () => {
  it('folder: akar, satu atau tiga tingkat; huruf besar dinormalkan', () => {
    expect(mediaFolderSchema.parse('')).toBe('');
    expect(mediaFolderSchema.parse('Produk')).toBe('produk');
    expect(mediaFolderSchema.parse('produk/sepatu-lari/2026')).toBe('produk/sepatu-lari/2026');
  });

  it('folder: menolak traversal, spasi, garis miring ganda, > 3 tingkat', () => {
    for (const bad of ['../x', 'a//b', 'a b', '/a', 'a/', 'a/b/c/d', 'a_b']) {
      expect(mediaFolderSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('ubah media: fokus 0–100, nama wajib, alt boleh kosong per bahasa', () => {
    const ok = mediaUpdateSchema.parse({
      name: ' Logo ',
      folder: '',
      alt: { id: 'Logo toko', en: '' },
      focalX: '30',
      focalY: 100,
    });
    expect(ok).toEqual({
      name: 'Logo',
      folder: '',
      alt: { id: 'Logo toko', en: '' },
      focalX: 30,
      focalY: 100,
    });
    expect(mediaUpdateSchema.safeParse({ ...ok, focalX: 101 }).success, 'fokus > 100 ditolak').toBe(
      false,
    );
    expect(mediaUpdateSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false);
    expect(mediaUpdateSchema.safeParse({ ...ok, siteId: 'lain' }).success, 'field asing').toBe(
      false,
    );
  });

  it('versi ukuran: dimensi wajar', () => {
    expect(mediaVariantSchema.safeParse({ width: 0, height: 1, r2Key: 'k', size: 1 }).success).toBe(
      false,
    );
    expect(
      mediaVariantSchema.safeParse({ width: 9000, height: 1, r2Key: 'k', size: 1 }).success,
    ).toBe(false);
  });
});
