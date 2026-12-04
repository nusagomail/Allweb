import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { forSite, toSiteId, type Db, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  blogPath,
  findTerm,
  getPost,
  listPosts,
  listPostsForSitemap,
  matchBlogRoute,
  nextScheduledPost,
  type BlogRoute,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const A = toSiteId('00000000-0000-4000-8000-00000000000a');
const B = toSiteId('00000000-0000-4000-8000-00000000000b');
const NOW = new Date(Date.UTC(2026, 11, 3));

let db: Db;
let dispose: () => Promise<void>;
let a: SiteScope;

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  dispose = t.dispose;
  for (const file of ['local.sql', 'content-local.sql']) {
    const sql = readFileSync(join(seedDir, file), 'utf8');
    await t.d1.exec(sql.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
  }
  a = forSite(db, A);
});
afterAll(async () => {
  await dispose();
});

describe('route blog', () => {
  const cases: [string, BlogRoute | null][] = [
    ['/blog', { kind: 'index', page: 1 }],
    ['/blog/page/2', { kind: 'index', page: 2 }],
    ['/blog/page/12', { kind: 'index', page: 12 }],
    ['/blog/judul-artikel', { kind: 'post', slug: 'judul-artikel' }],
    ['/blog/category/tips', { kind: 'category', slug: 'tips', page: 1 }],
    ['/blog/category/tips/page/3', { kind: 'category', slug: 'tips', page: 3 }],
    ['/blog/tag/pemula', { kind: 'tag', slug: 'pemula', page: 1 }],
    ['/blog/page/1', null],
    ['/blog/page/0', null],
    ['/blog/page/02', null],
    ['/blog/', null],
    ['/blog/Judul', null],
    ['/blog/a/b', null],
    ['/blogger', null],
    ['/blog/category', { kind: 'post', slug: 'category' }],
  ];
  it.each(cases)('%s', (path, expected) => {
    expect(matchBlogRoute(path)).toEqual(expected);
    if (expected) expect(blogPath(expected)).toBe(path);
  });
});

describe('query blog (data seed lokal)', () => {
  it('daftar: hanya terbit, sudah waktunya, ada terjemahan; urut terbaru; paginasi', async () => {
    const p1 = await listPosts(a, { locale: 'id', now: NOW, limit: 10 });
    expect(p1.total).toBe(12); // 14 artikel - 1 draf - 1 terjadwal
    expect(p1.items).toHaveLength(10);
    expect(p1.items[0]?.slug).toBe('memulai-situs-pertama');
    const slugs = p1.items.map((p) => p.slug);
    expect(slugs).not.toContain('draf');
    expect(slugs).not.toContain('terjadwal');
    const dates = p1.items.map((p) => p.publishedAt.getTime());
    expect([...dates].sort((x, y) => y - x)).toEqual(dates);

    const p2 = await listPosts(a, { locale: 'id', now: NOW, limit: 10, offset: 10 });
    expect(p2.items).toHaveLength(2);

    const en = await listPosts(a, { locale: 'en', now: NOW, limit: 50 });
    expect(en.total).toBe(11); // tanpa artikel khusus bahasa Indonesia
    expect(en.items.map((p) => p.slug)).not.toContain('hanya-indonesia');
  });

  it('artikel terjadwal muncul setelah waktunya tiba', async () => {
    const future = await listPosts(a, {
      locale: 'id',
      now: new Date(Date.UTC(2099, 0, 2)),
      limit: 50,
    });
    expect(future.items.map((p) => p.slug)).toContain('terjadwal');
  });

  it('filter kategori & tag', async () => {
    const tips = await findTerm(a, 'category', 'tips', 'id');
    expect(tips?.name).toBe('Tips');
    const list = await listPosts(a, { locale: 'id', now: NOW, limit: 50, categoryId: tips?.id });
    expect(list.total).toBe(6); // memulai + catatan genap (5)
    const news = await findTerm(a, 'category', 'berita', 'en');
    expect(news?.name).toBe('News');
    const pemula = await findTerm(a, 'tag', 'pemula', 'id');
    const tagged = await listPosts(a, { locale: 'id', now: NOW, limit: 50, tagId: pemula?.id });
    expect(tagged.items.map((p) => p.slug).sort()).toEqual(['catatan-1', 'memulai-situs-pertama']);
    expect(await findTerm(a, 'tag', 'tidak-ada', 'id')).toBeNull();
  });

  it('detail artikel lengkap', async () => {
    const post = await getPost(a, { slug: 'memulai-situs-pertama', locale: 'en', now: NOW });
    expect(post).toMatchObject({
      title: 'Starting your first site',
      author: {
        name: 'Sari Wulandari',
        bio: 'Writer and web designer.',
        links: [{ label: 'Portofolio', url: 'https://example.com/sari' }],
      },
      categories: [{ slug: 'tips', name: 'Tips' }],
    });
    // Urut slug: desain, pemula.
    expect(post?.tags.map((t) => t.name)).toEqual(['Design', 'Beginner']);
    expect(post?.locales.sort()).toEqual(['en', 'id']);
    expect(post?.content.content.length).toBeGreaterThan(0);
    expect(post?.faq).toHaveLength(1);
    // Diubah 3 hari setelah terbit (seed).
    expect(post && post.updatedAt.getTime() - post.publishedAt.getTime()).toBe(3 * 86_400_000);
  });

  it('detail: draf, terjadwal, tanpa terjemahan → null', async () => {
    for (const [slug, locale] of [
      ['draf', 'id'],
      ['terjadwal', 'id'],
      ['hanya-indonesia', 'en'],
      ['tidak-ada', 'id'],
    ] as const) {
      expect(await getPost(a, { slug, locale, now: NOW })).toBeNull();
    }
  });

  it('isolasi situs: Demo B tidak melihat artikel Demo A', async () => {
    const b = forSite(db, B);
    expect((await listPosts(b, { locale: 'id', now: NOW, limit: 50 })).total).toBe(0);
    expect(await getPost(b, { slug: 'memulai-situs-pertama', locale: 'id', now: NOW })).toBeNull();
    expect(await findTerm(b, 'category', 'tips', 'id')).toBeNull();
  });
});

describe('sitemap artikel', () => {
  it('hanya artikel terbit (bukan draf/terjadwal), terbaru dulu, dengan bahasanya', async () => {
    const list = await listPostsForSitemap(a, NOW);
    const slugs = list.map((p) => p.slug);
    expect(slugs).toHaveLength(12);
    expect(slugs).not.toContain('terjadwal');
    expect(slugs).not.toContain('draf');
    expect(list.find((p) => p.slug === 'hanya-indonesia')?.locales).toEqual(['id']);
    expect(await listPostsForSitemap(forSite(db, B), NOW)).toEqual([]);
  });
  it('detail artikel membawa updatedAt', async () => {
    const post = await getPost(a, { slug: 'memulai-situs-pertama', locale: 'id', now: NOW });
    expect(post?.updatedAt).toBeInstanceOf(Date);
  });
});

describe('artikel terjadwal berikutnya', () => {
  it('artikel terjadwal paling dekat; tidak ada setelah semuanya terbit', async () => {
    expect((await nextScheduledPost(a, NOW))?.getTime()).toBe(Date.UTC(2099, 0, 1));
    expect(await nextScheduledPost(a, new Date(Date.UTC(2100, 0, 1)))).toBeNull();
    expect(await nextScheduledPost(forSite(db, B), NOW)).toBeNull();
  });
});
