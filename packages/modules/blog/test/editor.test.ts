import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { createPreviewToken } from '@allweb/core';
import { forSite, toSiteId, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createPost,
  createTerm,
  deleteTerm,
  discardPostDraft,
  getPost,
  getPostForEditor,
  getPreviewPost,
  listPosts,
  listPostsForAdmin,
  listTerms,
  nextScheduledPost,
  publishPost,
  renameTerm,
  savePostDraft,
  unschedulePost,
  updatePostSettings,
  validatePostDraft,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const NOW = new Date(Date.UTC(2026, 11, 4, 3));
const ACTOR = 'pemilik@example.com';
const HOUR = 3_600_000;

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

const doc = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }],
});

async function newPost(slug: string, title = 'Judul'): Promise<string> {
  const created = await createPost(a, { slug, title, locale: 'id' }, ACTOR);
  if (!created.ok) throw new Error(JSON.stringify(created.issues));
  return created.value.id;
}

describe('validasi draf artikel', () => {
  it('isi Tiptap dinormalkan; node/atribut di luar daftar izin ditolak atau dibuang', () => {
    const ok = validatePostDraft({
      title: '  Judul  ',
      excerpt: '',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { textAlign: 'left' },
            content: [
              {
                type: 'text',
                text: 'tautan',
                marks: [{ type: 'link', attrs: { href: '/kontak', target: '_blank', class: 'x' } }],
              },
            ],
          },
        ],
      },
      faq: [{ question: 'Apa?', answer: 'Ini.' }],
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.value.title).toBe('Judul');
    expect(ok.value.excerpt).toBeNull();
    expect(JSON.stringify(ok.value.content)).not.toMatch(/target|class|textAlign/);

    const bad = validatePostDraft({
      title: '',
      content: { type: 'doc', content: [{ type: 'image', attrs: { src: 'x' } }] },
      faq: [{ question: '', answer: 'x' }],
    });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    const paths = bad.issues.map((i) => i.path);
    expect(paths).toContain('title');
    expect(paths.some((p) => p.startsWith('content'))).toBe(true);
    expect(paths.some((p) => p.startsWith('faq.0'))).toBe(true);

    const js = validatePostDraft({
      title: 'x',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'x',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
              },
            ],
          },
        ],
      },
    });
    expect(js.ok).toBe(false);
  });
});

describe('editor artikel: buat → draf → terbit', () => {
  it('alur lengkap; situs publik baru berubah setelah terbit', async () => {
    const id = await newPost('panduan-baru', 'Panduan baru');
    expect(await getPost(a, { slug: 'panduan-baru', locale: 'id', now: NOW })).toBeNull();
    expect(
      (await createPost(a, { slug: 'panduan-baru', title: 'x', locale: 'id' }, ACTOR)).ok,
    ).toBe(false);

    const saved = await savePostDraft(
      a,
      id,
      'id',
      { title: 'Panduan baru', excerpt: 'Ringkas.', content: doc('Halo'), faq: [] },
      ACTOR,
    );
    expect(saved.ok).toBe(true);
    const settings = await updatePostSettings(a, id, {
      slug: 'panduan',
      authorId: 'demo-a-author-sari',
      coverMediaId: '',
      categoryIds: ['demo-a-cat-tips'],
      tagIds: ['demo-a-tag-pemula', 'demo-a-tag-pemula'],
    });
    expect(settings.ok).toBe(true);

    const rows = await listPostsForAdmin(a, NOW);
    expect(rows.find((r) => r.id === id)).toMatchObject({ state: 'draft', slug: 'panduan' });

    const published = await publishPost(a, id, { mode: 'now' }, NOW);
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    expect(published.value).toMatchObject({ locales: ['id'], live: true });
    const live = await getPost(a, { slug: 'panduan', locale: 'id', now: NOW });
    expect(live).toMatchObject({
      title: 'Panduan baru',
      excerpt: 'Ringkas.',
      author: { name: 'Sari Wulandari' },
      categories: [{ slug: 'tips' }],
      tags: [{ slug: 'pemula' }],
    });

    // Perubahan berikutnya: draf dulu, publik tetap versi lama sampai terbit lagi.
    await savePostDraft(a, id, 'id', { title: 'Panduan revisi', content: doc('Baru') }, ACTOR);
    expect((await getPost(a, { slug: 'panduan', locale: 'id', now: NOW }))?.title).toBe(
      'Panduan baru',
    );
    const editor = await getPostForEditor(a, id, NOW);
    expect(editor?.state).toBe('changed');
    const later = new Date(NOW.getTime() + HOUR);
    const again = await publishPost(a, id, { mode: 'now' }, later);
    expect(again.ok && again.value.post.publishedAt?.getTime()).toBe(NOW.getTime());
    expect((await getPost(a, { slug: 'panduan', locale: 'id', now: later }))?.title).toBe(
      'Panduan revisi',
    );
    expect((await publishPost(a, id, { mode: 'now' }, later)).ok).toBe(false);

    // Artikel yang sudah tayang: alamat terkunci, tidak bisa dijadwalkan.
    const slug = await updatePostSettings(a, id, { slug: 'lain' });
    expect(slug.ok).toBe(false);
    const schedule = await publishPost(
      a,
      id,
      { mode: 'schedule', at: new Date(later.getTime() + 24 * HOUR) },
      later,
    );
    expect(schedule.ok).toBe(false);
  });

  it('pengaturan menolak penulis/kategori/tag/gambar situs lain atau tidak dikenal', async () => {
    const id = await newPost('cek-pengaturan');
    for (const input of [
      { slug: 'cek-pengaturan', authorId: 'tidak-ada' },
      { slug: 'cek-pengaturan', coverMediaId: 'tidak-ada' },
      // Video tidak bisa jadi sampul (seed: media demo video).
      { slug: 'cek-pengaturan', coverMediaId: '00000000-0000-4000-8000-000000000007' },
      { slug: 'cek-pengaturan', categoryIds: ['demo-a-cat-tips', 'tidak-ada'] },
      { slug: 'cek-pengaturan', tagIds: ['tidak-ada'] },
      { slug: 'Bukan Slug' },
      { slug: 'memulai-situs-pertama' },
    ]) {
      expect((await updatePostSettings(a, id, input)).ok, JSON.stringify(input)).toBe(false);
    }
    // Situs B tidak bisa mengubah artikel situs A.
    expect((await updatePostSettings(b, id, { slug: 'curian' })).ok).toBe(false);
    expect((await savePostDraft(b, id, 'id', { title: 'x', content: doc('x') }, ACTOR)).ok).toBe(
      false,
    );
  });

  it('jadwal: tersembunyi sampai waktunya, bisa dibatalkan, waktu lampau ditolak', async () => {
    const id = await newPost('rilis-bulan-depan', 'Rilis');
    const past = await publishPost(
      a,
      id,
      { mode: 'schedule', at: new Date(NOW.getTime() - 1) },
      NOW,
    );
    expect(past.ok).toBe(false);

    const at = new Date(NOW.getTime() + 2 * HOUR);
    const scheduled = await publishPost(a, id, { mode: 'schedule', at }, NOW);
    expect(scheduled.ok && scheduled.value.live).toBe(false);
    expect((await listPostsForAdmin(a, NOW)).find((r) => r.id === id)?.state).toBe('scheduled');
    expect(await getPost(a, { slug: 'rilis-bulan-depan', locale: 'id', now: NOW })).toBeNull();
    expect((await nextScheduledPost(a, NOW))?.getTime()).toBeLessThanOrEqual(at.getTime());
    const after = new Date(at.getTime() + 1);
    expect(
      await getPost(a, { slug: 'rilis-bulan-depan', locale: 'id', now: after }),
    ).not.toBeNull();

    // Ubah jadwal (belum tayang) lalu batalkan.
    const moved = new Date(NOW.getTime() + 5 * HOUR);
    expect((await publishPost(a, id, { mode: 'schedule', at: moved }, NOW)).ok).toBe(true);
    expect((await unschedulePost(a, id, NOW)).ok).toBe(true);
    expect((await unschedulePost(a, id, NOW)).ok).toBe(false);
    const list = await listPosts(a, {
      locale: 'id',
      now: new Date(moved.getTime() + 1),
      limit: 50,
    });
    expect(list.items.map((p) => p.slug)).not.toContain('rilis-bulan-depan');
  });

  it('buang draf satu bahasa', async () => {
    const id = await newPost('buang-draf');
    expect(await discardPostDraft(a, id, 'id')).toBe(true);
    expect(await discardPostDraft(a, id, 'id')).toBe(false);
    expect((await publishPost(a, id, { mode: 'now' }, NOW)).ok).toBe(false);
  });
});

describe('kategori & tag', () => {
  it('buat, ganti nama, hapus; slug unik per situs; jumlah artikel', async () => {
    const created = await createTerm(a, 'category', { slug: 'panduan', name: { id: 'Panduan' } });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect((await createTerm(a, 'category', { slug: 'panduan', name: { id: 'X' } })).ok).toBe(
      false,
    );
    expect((await createTerm(a, 'category', { slug: 'kosong', name: {} })).ok).toBe(false);
    expect((await createTerm(b, 'category', { slug: 'panduan', name: { en: 'Guide' } })).ok).toBe(
      true,
    );
    expect(
      (await renameTerm(a, 'category', created.value.id, { id: 'Panduan', en: 'Guides' })).ok,
    ).toBe(true);
    expect((await renameTerm(b, 'category', created.value.id, { id: 'Curian' })).ok).toBe(false);

    const tips = (await listTerms(a, 'category')).find((t) => t.slug === 'tips');
    expect(tips?.postCount).toBeGreaterThan(0);

    expect(await deleteTerm(b, 'category', created.value.id)).toBe(false);
    expect(await deleteTerm(a, 'category', created.value.id)).toBe(true);
    expect((await listTerms(a, 'category')).map((t) => t.slug)).not.toContain('panduan');

    const tag = await createTerm(a, 'tag', { slug: 'baru', name: { id: 'Baru' } });
    expect(tag.ok).toBe(true);
  });
});

describe('pratinjau artikel', () => {
  it('menampilkan draf (bukan versi terbit); token halaman tidak berlaku untuk artikel', async () => {
    const id = await newPost('pratinjau-artikel', 'Versi draf');
    await savePostDraft(a, id, 'id', { title: 'Versi draf', content: doc('Isi draf') }, ACTOR);
    await updatePostSettings(a, id, { slug: 'pratinjau-artikel', tagIds: ['demo-a-tag-desain'] });
    const token = await createPreviewToken(a, { kind: 'post', id, locale: 'id' }, NOW);
    if (!token) throw new Error('token');
    const preview = await getPreviewPost(a, token, NOW);
    expect(preview).toMatchObject({
      title: 'Versi draf',
      locale: 'id',
      publishedAt: NOW,
      tags: [{ slug: 'desain' }],
    });
    expect(await getPreviewPost(b, token, NOW)).toBeNull();
    expect(await getPreviewPost(a, token, new Date(NOW.getTime() + HOUR))).toBeNull();
    expect(await createPreviewToken(b, { kind: 'post', id, locale: 'id' }, NOW)).toBeNull();
    // Tidak ada isi bahasa Inggris.
    const en = await createPreviewToken(a, { kind: 'post', id, locale: 'en' }, NOW);
    expect(en && (await getPreviewPost(a, en, NOW))).toBeNull();
  });
});
