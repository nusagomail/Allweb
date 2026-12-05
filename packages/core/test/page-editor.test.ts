import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { forSite, toSiteId, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  changePageSlug,
  createPage,
  createPreviewToken,
  discardPageDraft,
  getPage,
  getPageForEditor,
  getPreviewPage,
  listPagesForAdmin,
  PREVIEW_TTL_MS,
  publishPage,
  savePageDraft,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const NOW = new Date(Date.UTC(2026, 11, 4));
const ACTOR = 'pemilik@example.com';
const MEDIA_A = '00000000-0000-4000-8000-000000000002';
const MEDIA_VIDEO = '00000000-0000-4000-8000-000000000007';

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
  a = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000a'));
  b = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000b'));
});
afterAll(async () => {
  await dispose();
});

const hero = (heading: string) => ({ id: 'hero', type: 'hero', v: 1, data: { heading } });

describe('editor halaman: buat → draf → terbit', () => {
  it('alur lengkap; situs publik baru berubah setelah terbit', async () => {
    const created = await createPage(a, { slug: 'layanan', title: 'Layanan', locale: 'id' }, ACTOR);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.value.id;
    expect(await getPage(a, { slug: 'layanan', locale: 'id', now: NOW })).toBeNull();

    const saved = await savePageDraft(
      a,
      id,
      'id',
      { title: 'Layanan kami', seoDescription: '  ', blocks: [hero('Apa yang kami kerjakan')] },
      ACTOR,
    );
    expect(saved.ok && saved.value.seoDescription).toBeNull();
    let row = (await listPagesForAdmin(a, NOW)).find((p) => p.id === id);
    expect(row).toMatchObject({ state: 'draft', draftLocales: ['id'], liveLocales: [] });

    const pub = await publishPage(a, id, NOW);
    expect(pub.ok && pub.value.locales).toEqual(['id']);
    const live = await getPage(a, { slug: 'layanan', locale: 'id', now: NOW });
    expect(live?.title).toBe('Layanan kami');
    expect(live?.blocks).toEqual([
      {
        id: 'hero',
        type: 'hero',
        v: 1,
        data: { heading: 'Apa yang kami kerjakan', actions: [], align: 'start' },
      },
    ]);

    // Ubah lagi: situs publik tetap versi lama sampai terbit.
    await savePageDraft(a, id, 'id', { title: 'Layanan baru', blocks: [] }, ACTOR);
    row = (await listPagesForAdmin(a, NOW)).find((p) => p.id === id);
    expect(row?.state).toBe('changed');
    expect((await getPage(a, { slug: 'layanan', locale: 'id', now: NOW }))?.title).toBe(
      'Layanan kami',
    );
    expect(await discardPageDraft(a, id, 'id')).toBe(true);
    expect((await publishPage(a, id, NOW)).ok).toBe(false); // tidak ada perubahan

    // Bahasa baru lewat draf, lalu terbit.
    await savePageDraft(a, id, 'en', { title: 'Services', blocks: [] }, ACTOR);
    const later = new Date(NOW.getTime() + 60_000);
    const pub2 = await publishPage(a, id, later);
    expect(pub2.ok && pub2.value.page.publishedAt?.getTime()).toBe(NOW.getTime());
    expect((await getPage(a, { slug: 'layanan', locale: 'en', now: later }))?.title).toBe(
      'Services',
    );
    expect((await getPageForEditor(a, id, later))?.drafts).toEqual({});

    // Slug halaman terbit dikunci.
    expect((await changePageSlug(a, id, 'jasa')).ok).toBe(false);
  });

  it('validasi: blok rusak, ID ganda, gambar asing, slug dipakai', async () => {
    expect((await createPage(a, { slug: 'tentang', title: 'X', locale: 'id' }, ACTOR)).ok).toBe(
      false,
    );
    expect((await createPage(a, { slug: 'Bukan Slug', title: 'X', locale: 'id' }, ACTOR)).ok).toBe(
      false,
    );
    const created = await createPage(
      a,
      { slug: 'uji-validasi', title: 'Uji', locale: 'id' },
      ACTOR,
    );
    if (!created.ok) throw new Error('gagal');
    const id = created.value.id;

    const bad = await savePageDraft(
      a,
      id,
      'id',
      {
        title: 'Uji',
        blocks: [
          hero('Satu'),
          hero('Dua'),
          { id: 'x', type: 'tidak_ada', v: 1, data: {} },
          {
            id: 'cta',
            type: 'cta',
            v: 1,
            data: { heading: 'H', action: { label: 'L', href: 'javascript:alert(1)' } },
          },
          {
            id: 'img',
            type: 'image',
            v: 1,
            data: { image: { mediaId: '11111111-1111-4111-8111-111111111111' } },
          },
          // Jenis media harus cocok: video di isian video, gambar di isian gambar.
          { id: 'vid', type: 'video', v: 1, data: { video: { mediaId: MEDIA_A } } },
          { id: 'img2', type: 'image', v: 1, data: { image: { mediaId: MEDIA_VIDEO } } },
        ],
      },
      ACTOR,
    );
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    const paths = bad.issues.map((i) => i.path);
    expect(paths).toContain('blocks.1');
    expect(paths).toContain('blocks.2');
    expect(paths.some((p) => p.startsWith('blocks.3.action.href'))).toBe(true);
    expect(bad.issues).toContainEqual({
      path: 'blocks.4',
      message: 'Gambar tidak ditemukan: 11111111-1111-4111-8111-111111111111',
    });
    expect(bad.issues).toContainEqual({ path: 'blocks.5', message: 'Pilih file video' });
    expect(bad.issues).toContainEqual({
      path: 'blocks.6',
      message: 'Pilih file gambar, bukan video',
    });

    const ok = await savePageDraft(
      a,
      id,
      'id',
      {
        title: 'Uji',
        blocks: [{ id: 'img', type: 'image', v: 1, data: { image: { mediaId: MEDIA_A } } }],
      },
      ACTOR,
    );
    expect(ok.ok).toBe(true);
    // Media situs A tidak boleh dipakai situs B.
    const createdB = await createPage(b, { slug: 'uji-b', title: 'B', locale: 'en' }, ACTOR);
    if (!createdB.ok) throw new Error('gagal');
    const cross = await savePageDraft(
      b,
      createdB.value.id,
      'en',
      {
        title: 'B',
        blocks: [{ id: 'img', type: 'image', v: 1, data: { image: { mediaId: MEDIA_A } } }],
      },
      ACTOR,
    );
    expect(cross.ok).toBe(false);

    expect((await changePageSlug(a, id, 'uji-validasi-2')).ok).toBe(true);
    expect((await changePageSlug(a, id, 'tentang')).ok).toBe(false);
  });

  it('isolasi: halaman situs lain tidak bisa diedit/diterbitkan', async () => {
    const tentang = (await listPagesForAdmin(a, NOW)).find((p) => p.slug === 'tentang');
    if (!tentang) throw new Error('seed');
    expect(
      (await savePageDraft(b, tentang.id, 'id', { title: 'Retas', blocks: [] }, ACTOR)).ok,
    ).toBe(false);
    expect((await publishPage(b, tentang.id, NOW)).ok).toBe(false);
    expect(await getPageForEditor(b, tentang.id, NOW)).toBeNull();
    expect(
      await createPreviewToken(b, { kind: 'page', id: tentang.id, locale: 'id' }, NOW),
    ).toBeNull();
  });
});

describe('pratinjau', () => {
  it('token menampilkan draf; kedaluwarsa, salah situs, atau acak → null', async () => {
    const tentang = (await listPagesForAdmin(a, NOW)).find((p) => p.slug === 'tentang');
    if (!tentang) throw new Error('seed');
    await savePageDraft(a, tentang.id, 'en', { title: 'About (draft)', blocks: [] }, ACTOR);

    const token = await createPreviewToken(a, { kind: 'page', id: tentang.id, locale: 'en' }, NOW);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    if (!token) return;
    const preview = await getPreviewPage(a, token, NOW);
    expect(preview).toMatchObject({ title: 'About (draft)', locale: 'en', slug: 'tentang' });
    expect(preview?.locales.sort()).toEqual(['en', 'id']);
    // Bahasa tanpa draf → versi terbit.
    const tokenId = await createPreviewToken(
      a,
      { kind: 'page', id: tentang.id, locale: 'id' },
      NOW,
    );
    expect((await getPreviewPage(a, tokenId ?? '', NOW))?.title).toBe('Tentang kami');

    expect(await getPreviewPage(b, token, NOW)).toBeNull();
    expect(await getPreviewPage(a, token, new Date(NOW.getTime() + PREVIEW_TTL_MS))).toBeNull();
    expect(await getPreviewPage(a, 'x'.repeat(43), NOW)).toBeNull();
    expect(await getPreviewPage(a, '../../etc', NOW)).toBeNull();
    // Situs publik belum berubah.
    expect((await getPage(a, { slug: 'tentang', locale: 'en', now: NOW }))?.title).toBe('About us');
    await discardPageDraft(a, tentang.id, 'en');
  });
});
