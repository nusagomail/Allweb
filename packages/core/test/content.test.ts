import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { forSite, toSiteId, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  findRedirect,
  getPage,
  listPagesForLlms,
  listPagesForSitemap,
  nextScheduledPage,
  loadMedia,
  mediaKeyForSite,
  mediaSrcset,
  pagePath,
  pageSlugFromPath,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const A = '00000000-0000-4000-8000-00000000000a';
const NOW = new Date(Date.UTC(2026, 11, 3));

let a: SiteScope;
let b: SiteScope;
let dispose: () => Promise<void>;
beforeAll(async () => {
  const t = await createTestDb();
  dispose = t.dispose;
  for (const file of ['local.sql', 'content-local.sql']) {
    const sql = readFileSync(join(seedDir, file), 'utf8');
    await t.d1.exec(sql.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
  }
  a = forSite(t.db, toSiteId(A));
  b = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000b'));
});
afterAll(async () => {
  await dispose();
});

describe('path halaman', () => {
  it.each([
    ['/', 'home'],
    ['/tentang', 'tentang'],
    ['/tentang-kami-2', 'tentang-kami-2'],
    ['/home', null],
    ['/tentang/', null],
    ['/Tentang', null],
    ['/a/b', null],
    ['/blog/x', null],
  ])('%s → %s', (path, slug) => {
    expect(pageSlugFromPath(path)).toBe(slug);
    if (slug) expect(pagePath(slug)).toBe(path);
  });
});

describe('getPage', () => {
  it('halaman terbit dalam bahasa yang diminta', async () => {
    const home = await getPage(a, { slug: 'home', locale: 'en', now: NOW });
    expect(home).toMatchObject({ title: 'Home', slug: 'home' });
    expect(Array.isArray(home?.blocks)).toBe(true);
    expect(home?.locales.sort()).toEqual(['en', 'id']);
  });

  it('draf, terjadwal, tidak ada, dan situs lain → null', async () => {
    expect(await getPage(a, { slug: 'rahasia', locale: 'id', now: NOW })).toBeNull();
    expect(await getPage(a, { slug: 'nanti', locale: 'id', now: NOW })).toBeNull();
    expect(await getPage(a, { slug: 'tidak-ada', locale: 'id', now: NOW })).toBeNull();
    expect(await getPage(b, { slug: 'tentang', locale: 'id', now: NOW })).toBeNull();
    expect(
      await getPage(a, { slug: 'nanti', locale: 'id', now: new Date(Date.UTC(2099, 1, 1)) }),
    ).not.toBeNull();
  });
});

describe('media', () => {
  it('loadMedia: URL /media/<kunci>, alt per bahasa, hanya milik situs', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const m = await loadMedia(a, [id, id, 'tidak-ada'], 'en');
    expect(m.get(id)).toEqual({
      url: `/media/${A}/demo/hero.svg`,
      width: 1200,
      height: 675,
      alt: 'Illustration of mountains at dawn',
      mime: 'image/svg+xml',
      focalX: 50,
      focalY: 50,
      createdAt: expect.any(Date) as Date,
    });
    expect(m.size).toBe(1);
    expect((await loadMedia(b, [id], 'en')).size).toBe(0);
    expect((await loadMedia(a, [], 'en')).size).toBe(0);
  });

  it('mediaSrcset: versi kecil urut naik + file asli terbesar; SVG/tanpa versi → tidak ada', () => {
    const v = (width: number) => ({ width, r2Key: `${A}/m/x/${String(width)}.webp` });
    expect(
      mediaSrcset({ r2Key: `${A}/m/x/original.jpg`, width: 1200, variants: [v(960), v(480)] }),
    ).toBe(
      `/media/${A}/m/x/480.webp 480w, /media/${A}/m/x/960.webp 960w, /media/${A}/m/x/original.jpg 1200w`,
    );
    expect(mediaSrcset({ r2Key: `${A}/x.svg`, width: null, variants: [v(480)] })).toBeUndefined();
    expect(mediaSrcset({ r2Key: `${A}/x.png`, width: 400, variants: [] })).toBeUndefined();
  });

  it.each([
    [`${A}/demo/hero.svg`, true],
    [`${A}/2026/12/foto-1.webp`, true],
    ['00000000-0000-4000-8000-00000000000b/demo/hero.svg', false],
    [`${A}/../b/x.svg`, false],
    [`${A}//x.svg`, false],
    [`${A}/./x.svg`, false],
    [`${A}/x y.svg`, false],
    [`/${A}/x.svg`, false],
    [A, false],
  ])('mediaKeyForSite(%s) → %s', (key, ok) => {
    expect(mediaKeyForSite(key, A)).toBe(ok ? key : null);
  });
});

describe('sitemap halaman', () => {
  it('hanya halaman terbit, dengan bahasa yang tersedia', async () => {
    const list = await listPagesForSitemap(a, NOW);
    expect(list.map((p) => p.slug)).toEqual(['home', 'tentang']);
    expect(list[0]?.locales.sort()).toEqual(['en', 'id']);
    expect(list[0]?.updatedAt).toBeInstanceOf(Date);
    expect((await listPagesForSitemap(b, NOW)).map((p) => p.slug)).toEqual(['home']);
  });
});

describe('llms.txt halaman', () => {
  it('per bahasa, beranda dulu, dengan deskripsi SEO', async () => {
    const id = await listPagesForLlms(a, 'id', NOW);
    expect(id.map((p) => p.slug)).toEqual(['home', 'tentang']);
    expect(id[0]?.title).toBeTruthy();
    expect(await listPagesForLlms(a, 'en', NOW)).toHaveLength(2);
    expect((await listPagesForLlms(b, 'id', NOW)).map((p) => p.slug)).toEqual(['home']);
  });
});

describe('konten terjadwal berikutnya', () => {
  it('halaman terjadwal paling dekat; draf diabaikan; situs lain tidak ikut', async () => {
    expect((await nextScheduledPage(a, NOW))?.getTime()).toBe(Date.UTC(2099, 0, 1));
    expect(await nextScheduledPage(a, new Date(Date.UTC(2100, 0, 1)))).toBeNull();
    expect(await nextScheduledPage(b, NOW)).toBeNull();
  });
});

describe('redirect', () => {
  it('dari tabel redirects (301/302), hanya milik situs ini', async () => {
    expect(await findRedirect(a, '/profil-lama')).toEqual({ location: '/tentang', status: 301 });
    expect(await findRedirect(a, '/promo')).toEqual({ location: '/blog', status: 302 });
    expect(await findRedirect(b, '/profil-lama')).toBeNull();
  });
  it('garis miring di akhir → tanpa garis miring (query tetap), kecuali beranda bahasa', async () => {
    expect(await findRedirect(a, '/tentang/', '?x=1')).toEqual({
      location: '/tentang?x=1',
      status: 301,
    });
    expect(await findRedirect(a, '/a//')).toEqual({ location: '/a', status: 301 });
    expect(await findRedirect(a, '/en/')).toBeNull();
    expect(await findRedirect(a, '/')).toBeNull();
    expect(await findRedirect(a, '/tidak-ada')).toBeNull();
  });
});
