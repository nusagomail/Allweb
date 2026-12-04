import { eq, getTableColumns, getTableName, isTable } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  authorLinksSchema,
  authors,
  categories,
  contactMessageInputSchema,
  createSite,
  forSite,
  localizedTextSchema,
  media,
  navItemsSchema,
  newId,
  pages,
  pageTranslations,
  postCategories,
  postDrafts,
  posts,
  postTranslations,
  previewTokens,
  redirectInputSchema,
  redirects,
  type ScopedInsert,
  sites,
  type SiteId,
} from '../src';
import * as schema from '../src/schema';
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

describe('aturan skema', () => {
  it('SEMUA tabel selain `sites` punya kolom site_id', () => {
    const tables = Object.values(schema).filter((v) => isTable(v));
    expect(tables.length).toBeGreaterThanOrEqual(16);
    for (const table of tables) {
      if (table === sites) continue;
      expect(getTableColumns(table), getTableName(table)).toHaveProperty('siteId');
    }
  });
});

describe('halaman & terjemahan', () => {
  it('slug unik per situs, tapi boleh sama di situs berbeda', async () => {
    await forSite(t.db, A).insert(pages, { id: newId(), slug: 'tentang' });
    await forSite(t.db, B).insert(pages, { id: newId(), slug: 'tentang' });
    await expect(
      forSite(t.db, A).insert(pages, { id: newId(), slug: 'tentang' }),
    ).rejects.toThrow();
  });

  it('terjemahan tidak bisa menempel ke halaman situs lain (FK komposit)', async () => {
    const [page] = await forSite(t.db, A).insert(pages, { id: newId(), slug: 'home' });
    if (!page) throw new Error('setup');
    await forSite(t.db, A).insert(pageTranslations, {
      pageId: page.id,
      locale: 'id',
      title: 'Beranda',
    });
    await expect(
      forSite(t.db, B).insert(pageTranslations, { pageId: page.id, locale: 'en', title: 'Home' }),
    ).rejects.toThrow();
  });

  it('satu terjemahan per locale; locale di luar id/en ditolak', async () => {
    const [page] = await forSite(t.db, A).insert(pages, { id: newId(), slug: 'home' });
    if (!page) throw new Error('setup');
    const scope = forSite(t.db, A);
    await scope.insert(pageTranslations, { pageId: page.id, locale: 'id', title: 'Beranda' });
    await expect(
      scope.insert(pageTranslations, { pageId: page.id, locale: 'id', title: 'Lagi' }),
    ).rejects.toThrow();
    await expect(
      // @ts-expect-error locale tidak valid
      scope.insert(pageTranslations, { pageId: page.id, locale: 'fr', title: 'Accueil' }),
    ).rejects.toThrow();
  });

  it('menghapus halaman ikut menghapus terjemahannya', async () => {
    const scope = forSite(t.db, A);
    const [page] = await scope.insert(pages, { id: newId(), slug: 'home' });
    if (!page) throw new Error('setup');
    await scope.insert(pageTranslations, { pageId: page.id, locale: 'id', title: 'Beranda' });
    await scope.delete(pages);
    expect(await scope.findMany(pageTranslations)).toHaveLength(0);
  });

  it('slug dengan huruf besar/spasi ditolak database', async () => {
    await expect(
      forSite(t.db, A).insert(pages, { id: newId(), slug: 'Tentang Kami' }),
    ).rejects.toThrow();
  });
});

describe('blog', () => {
  it('artikel tidak bisa memakai penulis/media/kategori situs lain', async () => {
    const [authorB] = await forSite(t.db, B).insert(authors, { id: newId(), name: 'Penulis B' });
    const [mediaB] = await forSite(t.db, B).insert(media, {
      id: newId(),
      r2Key: `${B}/x.webp`,
      mime: 'image/webp',
      size: 10,
    });
    const [catB] = await forSite(t.db, B).insert(categories, {
      id: newId(),
      slug: 'berita',
      name: { id: 'Berita' },
    });
    if (!authorB || !mediaB || !catB) throw new Error('setup');

    const a = forSite(t.db, A);
    await expect(
      a.insert(posts, { id: newId(), slug: 'p1', authorId: authorB.id }),
    ).rejects.toThrow();
    await expect(
      a.insert(posts, { id: newId(), slug: 'p2', coverMediaId: mediaB.id }),
    ).rejects.toThrow();

    const [post] = await a.insert(posts, { id: newId(), slug: 'p3' });
    if (!post) throw new Error('setup');
    await expect(
      a.insert(postCategories, { postId: post.id, categoryId: catB.id }),
    ).rejects.toThrow();
  });

  it('relasi dalam situs yang sama berhasil, data JSON tersimpan utuh', async () => {
    const a = forSite(t.db, A);
    const [author] = await a.insert(authors, {
      id: newId(),
      name: 'Rina',
      links: [{ label: 'LinkedIn', url: 'https://linkedin.com/in/rina' }],
    });
    const [cat] = await a.insert(categories, {
      id: newId(),
      slug: 'tips',
      name: { id: 'Tips', en: 'Tips' },
    });
    if (!author || !cat) throw new Error('setup');
    const [post] = await a.insert(posts, {
      id: newId(),
      slug: 'halo',
      authorId: author.id,
      status: 'published',
    });
    if (!post) throw new Error('setup');
    await a.insert(postCategories, { postId: post.id, categoryId: cat.id });
    await a.insert(postTranslations, {
      postId: post.id,
      locale: 'id',
      title: 'Halo',
      faq: [{ question: 'Apa?', answer: 'Ini.' }],
    });

    const [tr] = await a.findMany(postTranslations);
    expect(tr?.faq).toEqual([{ question: 'Apa?', answer: 'Ini.' }]);
    expect(tr?.content).toEqual({ type: 'doc', content: [] });
    expect(await forSite(t.db, B).findMany(posts)).toHaveLength(0);
  });

  it('draf artikel ikut terhapus bersama artikelnya; token pratinjau tepat satu target', async () => {
    const scope = forSite(t.db, A);
    const [post] = await scope.insert(posts, { id: newId(), slug: 'draf' });
    const [page] = await scope.insert(pages, { id: newId(), slug: 'hal' });
    if (!post || !page) throw new Error('setup');
    await scope.insert(postDrafts, {
      postId: post.id,
      locale: 'id',
      title: 'Draf',
      updatedBy: 'a@x',
    });
    await expect(
      forSite(t.db, B).insert(postDrafts, {
        postId: post.id,
        locale: 'en',
        title: 'X',
        updatedBy: 'a@x',
      }),
    ).rejects.toThrow();
    const expiresAt = new Date(Date.now() + 60_000);
    await scope.insert(previewTokens, { tokenHash: 'a', postId: post.id, locale: 'id', expiresAt });
    await scope.insert(previewTokens, { tokenHash: 'b', pageId: page.id, locale: 'id', expiresAt });
    await expect(
      scope.insert(previewTokens, { tokenHash: 'c', locale: 'id', expiresAt }),
    ).rejects.toThrow();
    await expect(
      scope.insert(previewTokens, {
        tokenHash: 'd',
        pageId: page.id,
        postId: post.id,
        locale: 'id',
        expiresAt,
      }),
    ).rejects.toThrow();
    await scope.delete(posts, eq(posts.id, post.id));
    expect(await scope.count(postDrafts)).toBe(0);
    expect((await scope.findMany(previewTokens)).map((r) => r.tokenHash)).toEqual(['b']);
  });

  it('media yang dipakai sebagai cover tidak bisa dihapus', async () => {
    const a = forSite(t.db, A);
    const [m] = await a.insert(media, {
      id: newId(),
      r2Key: `${A}/c.webp`,
      mime: 'image/webp',
      size: 1,
    });
    if (!m) throw new Error('setup');
    await a.insert(posts, { id: newId(), slug: 'x', coverMediaId: m.id });
    await expect(a.delete(media)).rejects.toThrow();
  });

  it('menghapus situs menghapus seluruh kontennya (tanpa melanggar FK)', async () => {
    const a = forSite(t.db, A);
    const [m] = await a.insert(media, {
      id: newId(),
      r2Key: `${A}/c.webp`,
      mime: 'image/webp',
      size: 1,
    });
    if (!m) throw new Error('setup');
    const [author] = await a.insert(authors, { id: newId(), name: 'X', avatarMediaId: m.id });
    if (!author) throw new Error('setup');
    await a.insert(posts, { id: newId(), slug: 'x', coverMediaId: m.id, authorId: author.id });
    await t.d1.prepare('DELETE FROM sites WHERE id = ?').bind(A).run();
    expect(await a.findMany(posts)).toHaveLength(0);
    expect(await a.findMany(media)).toHaveLength(0);
  });
});

describe('redirect', () => {
  it('kode hanya 301/302, path harus diawali /, tidak boleh ke dirinya sendiri', async () => {
    const a = forSite(t.db, A);
    await a.insert(redirects, { id: newId(), fromPath: '/lama', toPath: '/baru' });
    // Meniru input tak tervalidasi: database tetap menolak kode selain 301/302.
    const badCode = { id: newId(), fromPath: '/x', toPath: '/y', code: 307 };
    await expect(
      a.insert(redirects, badCode as unknown as ScopedInsert<typeof redirects>),
    ).rejects.toThrow();
    await expect(
      a.insert(redirects, { id: newId(), fromPath: 'x', toPath: '/y' }),
    ).rejects.toThrow();
    await expect(
      a.insert(redirects, { id: newId(), fromPath: '/z', toPath: '/z' }),
    ).rejects.toThrow();
  });
});

describe('validasi Zod', () => {
  it('localizedText butuh minimal satu bahasa yang dikenal', () => {
    expect(localizedTextSchema.safeParse({ id: 'Berita' }).success).toBe(true);
    expect(localizedTextSchema.safeParse({}).success).toBe(false);
    expect(localizedTextSchema.safeParse({ fr: 'Nouvelles' }).success).toBe(false);
  });

  it('menu: href aman saja, maksimal 2 tingkat', () => {
    expect(navItemsSchema.safeParse([{ label: 'Blog', href: '/blog' }]).success).toBe(true);
    expect(navItemsSchema.safeParse([{ label: 'X', href: 'javascript:alert(1)' }]).success).toBe(
      false,
    );
    expect(navItemsSchema.safeParse([{ label: 'X', href: '//evil.test' }]).success).toBe(false);
    const deep = [
      {
        label: 'a',
        href: '/a',
        children: [{ label: 'b', href: '/b', children: [{ label: 'c', href: '/c' }] }],
      },
    ];
    expect(navItemsSchema.safeParse(deep).success).toBe(false);
  });

  it('redirect: target eksternal wajib https, tidak boleh protocol-relative', () => {
    expect(
      redirectInputSchema.safeParse({ fromPath: '/a', toPath: 'https://contoh.id/b' }).success,
    ).toBe(true);
    expect(redirectInputSchema.safeParse({ fromPath: '/a', toPath: '//evil.test' }).success).toBe(
      false,
    );
    expect(
      redirectInputSchema.safeParse({ fromPath: '/a', toPath: 'http://contoh.id' }).success,
    ).toBe(false);
    expect(redirectInputSchema.safeParse({ fromPath: '/a', toPath: '/b', code: 307 }).success).toBe(
      false,
    );
  });

  it('form kontak & tautan penulis', () => {
    expect(
      contactMessageInputSchema.safeParse({
        name: 'Budi',
        email: 'budi@contoh.id',
        message: 'Halo',
      }).success,
    ).toBe(true);
    expect(
      contactMessageInputSchema.safeParse({ name: 'Budi', email: 'bukan', message: 'Halo' })
        .success,
    ).toBe(false);
    expect(
      contactMessageInputSchema.safeParse({ name: '', email: 'b@c.id', message: 'x'.repeat(5001) })
        .success,
    ).toBe(false);
    expect(authorLinksSchema.safeParse([{ label: 'X', url: 'javascript:alert(1)' }]).success).toBe(
      false,
    );
  });
});
