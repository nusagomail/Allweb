/**
 * Editor artikel di admin (BLUEPRINT §7, ADR 0016). Polanya sama dengan editor halaman
 * (ADR 0015):
 *
 * - Isi per bahasa (judul, ringkasan, isi Tiptap, SEO, FAQ) disimpan sebagai draf di
 *   `post_drafts`; situs publik tetap membaca `post_translations` sampai diterbitkan.
 * - Pengaturan artikel (penulis, gambar sampul, kategori, tag, alamat) disimpan langsung.
 * - Terbit sekarang, atau dijadwalkan: `published_at` di masa depan = terjadwal (situs publik
 *   sudah menyembunyikannya dan edge cache dipotong sampai jadwal itu, ADR 0013).
 *
 * Semua query lewat `SiteScope` (`forSite`), jadi tidak bisa menyentuh situs lain.
 */
import { richTextSchema, type RichTextDocument } from '@allweb/blocks';
import {
  failure,
  oneLine,
  optionalText,
  readPreviewToken,
  zodIssues,
  type ValidationResult,
} from '@allweb/core';
import {
  authors,
  categories,
  contentSlugSchema,
  faqSchema,
  localeSchema,
  localizedTextSchema,
  media,
  postCategories,
  postDrafts,
  postTags,
  postTranslations,
  posts,
  tags,
  type Category,
  type Locale,
  type Post,
  type PostDraft,
  type PostTranslation,
  type SiteScope,
  type Tag,
} from '@allweb/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import { buildPostDetail, type PostDetail } from './queries';

// ---- Validasi isi per bahasa -------------------------------------------------------

export const postDraftInputSchema = z.object({
  title: oneLine(200).min(1, 'Judul wajib diisi'),
  excerpt: optionalText(z.string().trim().max(500)).default(null),
  content: richTextSchema,
  seoTitle: optionalText(oneLine(120)).default(null),
  seoDescription: optionalText(z.string().trim().max(300)).default(null),
  faq: faqSchema.default([]),
});
export type PostDraftInput = z.input<typeof postDraftInputSchema>;
export type PostDraftValue = z.output<typeof postDraftInputSchema>;

/** Validasi isi draf. Isi rich text dinormalkan (atribut tambahan editor dibuang). */
export function validatePostDraft(input: unknown): ValidationResult<PostDraftValue> {
  const parsed = postDraftInputSchema.safeParse(input);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, issues: zodIssues(parsed.error) };
}

// ---- Daftar & baca ------------------------------------------------------------------

export type AdminPostState = 'draft' | 'published' | 'changed' | 'scheduled';

export interface AdminPostRow {
  id: string;
  slug: string;
  state: AdminPostState;
  /** Judul per bahasa (draf diutamakan, lalu versi terbit). */
  titles: Partial<Record<Locale, string>>;
  publishedAt: Date | null;
  liveLocales: Locale[];
  draftLocales: Locale[];
  updatedAt: Date;
}

/** Sudah tayang di situs publik (terbit dan waktunya sudah lewat). */
export const isLive = (post: Post, now: Date): boolean =>
  post.status === 'published' && post.publishedAt !== null && post.publishedAt <= now;

function postState(post: Post, draftCount: number, now: Date): AdminPostState {
  if (post.status !== 'published') return 'draft';
  if (draftCount > 0) return 'changed';
  if (post.publishedAt && post.publishedAt > now) return 'scheduled';
  return 'published';
}

export async function listPostsForAdmin(scope: SiteScope, now: Date): Promise<AdminPostRow[]> {
  const [list, live, drafts] = await Promise.all([
    scope.findMany(posts),
    scope.findMany(postTranslations),
    scope.findMany(postDrafts),
  ]);
  const rows = list.map((post) => {
    const trs = live.filter((t) => t.postId === post.id);
    const drs = drafts.filter((d) => d.postId === post.id);
    const titles: Partial<Record<Locale, string>> = {};
    for (const t of trs) titles[t.locale] = t.title;
    for (const d of drs) titles[d.locale] = d.title;
    const updated = Math.max(
      post.updatedAt.getTime(),
      ...trs.map((t) => t.updatedAt.getTime()),
      ...drs.map((d) => d.updatedAt.getTime()),
    );
    return {
      id: post.id,
      slug: post.slug,
      state: postState(post, drs.length, now),
      titles,
      publishedAt: post.publishedAt,
      liveLocales: trs.map((t) => t.locale),
      draftLocales: drs.map((d) => d.locale),
      updatedAt: new Date(updated),
    };
  });
  // Terbaru diubah di atas.
  return rows.sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || (a.id < b.id ? -1 : 1),
  );
}

export interface PostEditorData {
  post: Post;
  state: AdminPostState;
  live: Partial<Record<Locale, PostTranslation>>;
  drafts: Partial<Record<Locale, PostDraft>>;
  categoryIds: string[];
  tagIds: string[];
}

export async function getPostForEditor(
  scope: SiteScope,
  postId: string,
  now: Date,
): Promise<PostEditorData | null> {
  const post = await scope.findFirst(posts, eq(posts.id, postId));
  if (!post) return null;
  const [trs, drs, cats, tagLinks] = await Promise.all([
    scope.findMany(postTranslations, eq(postTranslations.postId, postId)),
    scope.findMany(postDrafts, eq(postDrafts.postId, postId)),
    scope.findMany(postCategories, eq(postCategories.postId, postId)),
    scope.findMany(postTags, eq(postTags.postId, postId)),
  ]);
  const live: Partial<Record<Locale, PostTranslation>> = {};
  for (const t of trs) live[t.locale] = t;
  const drafts: Partial<Record<Locale, PostDraft>> = {};
  for (const d of drs) drafts[d.locale] = d;
  return {
    post,
    state: postState(post, drs.length, now),
    live,
    drafts,
    categoryIds: cats.map((c) => c.categoryId),
    tagIds: tagLinks.map((t) => t.tagId),
  };
}

// ---- Tulis ---------------------------------------------------------------------------

export const createPostInputSchema = z.object({
  slug: contentSlugSchema,
  title: oneLine(200).min(1, 'Judul wajib diisi'),
  locale: localeSchema,
});

const EMPTY_DOC: RichTextDocument = { type: 'doc', content: [] };

export async function createPost(
  scope: SiteScope,
  input: unknown,
  actor: string,
): Promise<ValidationResult<Post>> {
  const parsed = createPostInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const { slug, title, locale } = parsed.data;
  if (await scope.findFirst(posts, eq(posts.slug, slug))) {
    return failure('Alamat (slug) ini sudah dipakai', 'slug');
  }
  const [post] = await scope.insert(posts, { id: crypto.randomUUID(), slug, status: 'draft' });
  if (!post) throw new Error('Gagal membuat artikel');
  await scope.insert(postDrafts, {
    postId: post.id,
    locale,
    title,
    content: EMPTY_DOC,
    updatedBy: actor,
  });
  return { ok: true, value: post };
}

/** Simpan draf satu bahasa (membuat atau mengganti). */
export async function savePostDraft(
  scope: SiteScope,
  postId: string,
  locale: Locale,
  input: unknown,
  actor: string,
): Promise<ValidationResult<PostDraft>> {
  if (!(await scope.findFirst(posts, eq(posts.id, postId)))) {
    return failure('Artikel tidak ditemukan');
  }
  const result = validatePostDraft(input);
  if (!result.ok) return result;
  const values = { ...result.value, updatedBy: actor, updatedAt: new Date() };
  const where = and(eq(postDrafts.postId, postId), eq(postDrafts.locale, locale));
  const [updated] = await scope.update(postDrafts, values, where);
  if (updated) return { ok: true, value: updated };
  const [inserted] = await scope.insert(postDrafts, { postId, locale, ...values });
  if (!inserted) throw new Error('Gagal menyimpan draf');
  return { ok: true, value: inserted };
}

/** Buang draf satu bahasa. `true` bila ada yang dihapus. */
export async function discardPostDraft(
  scope: SiteScope,
  postId: string,
  locale: Locale,
): Promise<boolean> {
  const removed = await scope.delete(
    postDrafts,
    and(eq(postDrafts.postId, postId), eq(postDrafts.locale, locale)),
  );
  return removed.length > 0;
}

const optionalId = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().max(100).nullable(),
);
const idList = z.array(z.string().min(1).max(100)).max(50).default([]);

export const postSettingsSchema = z.object({
  slug: contentSlugSchema,
  authorId: optionalId,
  coverMediaId: optionalId,
  categoryIds: idList,
  tagIds: idList,
});
export type PostSettingsInput = z.input<typeof postSettingsSchema>;

/**
 * Simpan pengaturan artikel (langsung berlaku, tanpa draf). Penulis, gambar, kategori, dan
 * tag harus milik situs ini. Alamat hanya bisa diubah selama artikel belum pernah terbit.
 */
export async function updatePostSettings(
  scope: SiteScope,
  postId: string,
  input: unknown,
): Promise<ValidationResult<Post>> {
  const parsed = postSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const post = await scope.findFirst(posts, eq(posts.id, postId));
  if (!post) return failure('Artikel tidak ditemukan');
  const value = parsed.data;
  const categoryIds = [...new Set(value.categoryIds)];
  const tagIds = [...new Set(value.tagIds)];

  if (value.slug !== post.slug) {
    if (post.status === 'published' || post.publishedAt) {
      return failure('Alamat artikel yang sudah terbit tidak bisa diubah', 'slug');
    }
    if (await scope.findFirst(posts, eq(posts.slug, value.slug))) {
      return failure('Alamat (slug) ini sudah dipakai', 'slug');
    }
  }
  const [author, cover, cats, tagRows] = await Promise.all([
    value.authorId ? scope.findFirst(authors, eq(authors.id, value.authorId)) : null,
    value.coverMediaId ? scope.findFirst(media, eq(media.id, value.coverMediaId)) : null,
    categoryIds.length ? scope.findMany(categories, inArray(categories.id, categoryIds)) : [],
    tagIds.length ? scope.findMany(tags, inArray(tags.id, tagIds)) : [],
  ]);
  if (value.authorId && !author) return failure('Penulis tidak ditemukan', 'authorId');
  if (value.coverMediaId && !cover) return failure('Gambar tidak ditemukan', 'coverMediaId');
  if (cover?.mime.startsWith('video/')) {
    return failure('Sampul harus gambar, bukan video', 'coverMediaId');
  }
  if (cats.length !== categoryIds.length) return failure('Kategori tidak ditemukan', 'categoryIds');
  if (tagRows.length !== tagIds.length) return failure('Tag tidak ditemukan', 'tagIds');

  const [updated] = await scope.update(
    posts,
    {
      slug: value.slug,
      authorId: value.authorId,
      coverMediaId: value.coverMediaId,
      updatedAt: new Date(),
    },
    eq(posts.id, postId),
  );
  if (!updated) throw new Error('Gagal menyimpan pengaturan');
  await scope.delete(postCategories, eq(postCategories.postId, postId));
  await scope.delete(postTags, eq(postTags.postId, postId));
  if (categoryIds.length) {
    await scope.insert(
      postCategories,
      categoryIds.map((categoryId) => ({ postId, categoryId })),
    );
  }
  if (tagIds.length) {
    await scope.insert(
      postTags,
      tagIds.map((tagId) => ({ postId, tagId })),
    );
  }
  return { ok: true, value: updated };
}

export type PublishMode = { mode: 'now' } | { mode: 'schedule'; at: Date };

export interface PostPublishResult {
  post: Post;
  /** Bahasa yang isinya berubah karena terbit ini. */
  locales: Locale[];
  /** Sudah tayang setelah aksi ini (bukan terjadwal). */
  live: boolean;
}

/** Jadwal minimal sekian menit ke depan (hindari "jadwal" yang sebenarnya sudah lewat). */
export const MIN_SCHEDULE_MS = 60_000;

/**
 * Terbitkan semua draf artikel, sekarang atau terjadwal. Idempoten bila terputus:
 * salin draf → terjemahan terbit, set status & waktu terbit, lalu hapus draf.
 */
export async function publishPost(
  scope: SiteScope,
  postId: string,
  when: PublishMode,
  now: Date,
): Promise<ValidationResult<PostPublishResult>> {
  const data = await getPostForEditor(scope, postId, now);
  if (!data) return failure('Artikel tidak ditemukan');
  const { post } = data;
  const drafts = Object.values(data.drafts);
  const wasLive = isLive(post, now);

  let publishedAt: Date;
  if (when.mode === 'schedule') {
    if (wasLive) return failure('Artikel ini sudah tayang, jadi tidak bisa dijadwalkan', 'at');
    if (when.at.getTime() < now.getTime() + MIN_SCHEDULE_MS) {
      return failure('Waktu jadwal harus di masa depan', 'at');
    }
    publishedAt = when.at;
  } else {
    publishedAt = wasLive && post.publishedAt ? post.publishedAt : now;
  }

  const unchanged =
    drafts.length === 0 &&
    post.status === 'published' &&
    post.publishedAt?.getTime() === publishedAt.getTime();
  if (unchanged) return failure('Tidak ada perubahan untuk diterbitkan');
  if (drafts.length === 0 && Object.keys(data.live).length === 0) {
    return failure('Artikel belum punya isi');
  }
  // Validasi ulang: draf lama bisa jadi tidak valid lagi.
  for (const draft of drafts) {
    const check = validatePostDraft(draft);
    if (!check.ok) {
      return {
        ok: false,
        issues: check.issues.map((i) => ({ ...i, message: `[${draft.locale}] ${i.message}` })),
      };
    }
  }

  for (const draft of drafts) {
    const values = {
      title: draft.title,
      excerpt: draft.excerpt,
      content: draft.content,
      seoTitle: draft.seoTitle,
      seoDescription: draft.seoDescription,
      faq: draft.faq,
      updatedAt: now,
    };
    const where = and(
      eq(postTranslations.postId, postId),
      eq(postTranslations.locale, draft.locale),
    );
    const [updated] = await scope.update(postTranslations, values, where);
    if (!updated) await scope.insert(postTranslations, { postId, locale: draft.locale, ...values });
  }
  const [saved] = await scope.update(
    posts,
    { status: 'published', publishedAt, updatedAt: now },
    eq(posts.id, postId),
  );
  if (!saved) throw new Error('Gagal menerbitkan artikel');
  await scope.delete(postDrafts, eq(postDrafts.postId, postId));
  return {
    ok: true,
    value: { post: saved, locales: drafts.map((d) => d.locale), live: publishedAt <= now },
  };
}

/** Batalkan jadwal: artikel terjadwal kembali menjadi draf (isinya tetap tersimpan). */
export async function unschedulePost(
  scope: SiteScope,
  postId: string,
  now: Date,
): Promise<ValidationResult<Post>> {
  const post = await scope.findFirst(posts, eq(posts.id, postId));
  if (!post) return failure('Artikel tidak ditemukan');
  if (post.status !== 'published' || !post.publishedAt || post.publishedAt <= now) {
    return failure('Artikel ini tidak sedang dijadwalkan');
  }
  const [saved] = await scope.update(
    posts,
    { status: 'draft', publishedAt: null, updatedAt: now },
    eq(posts.id, postId),
  );
  if (!saved) throw new Error('Gagal membatalkan jadwal');
  return { ok: true, value: saved };
}

// ---- Kategori & tag -------------------------------------------------------------------

export type TermKind = 'category' | 'tag';

export const termInputSchema = z.object({
  slug: contentSlugSchema,
  name: localizedTextSchema,
});

export interface AdminTerm {
  id: string;
  slug: string;
  name: Category['name'];
  postCount: number;
}

const termTable = (kind: TermKind) => (kind === 'category' ? categories : tags);

export async function listTerms(scope: SiteScope, kind: TermKind): Promise<AdminTerm[]> {
  const table = termTable(kind);
  const [rows, links] = await Promise.all([
    scope.findMany(table, undefined, { orderBy: asc(table.slug) }),
    kind === 'category'
      ? scope.findMany(postCategories).then((l) => l.map((x) => x.categoryId))
      : scope.findMany(postTags).then((l) => l.map((x) => x.tagId)),
  ]);
  return rows.map((r: Category | Tag) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    postCount: links.filter((id) => id === r.id).length,
  }));
}

export async function createTerm(
  scope: SiteScope,
  kind: TermKind,
  input: unknown,
): Promise<ValidationResult<AdminTerm>> {
  const parsed = termInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const table = termTable(kind);
  if (await scope.findFirst(table, eq(table.slug, parsed.data.slug))) {
    return failure('Alamat (slug) ini sudah dipakai', 'slug');
  }
  const [row] = await scope.insert(table, { id: crypto.randomUUID(), ...parsed.data });
  if (!row) throw new Error('Gagal menyimpan');
  return { ok: true, value: { id: row.id, slug: row.slug, name: row.name, postCount: 0 } };
}

/** Ganti nama (alamat tetap, supaya tautan lama tidak rusak). */
export async function renameTerm(
  scope: SiteScope,
  kind: TermKind,
  id: string,
  name: unknown,
): Promise<ValidationResult<{ id: string }>> {
  const parsed = localizedTextSchema.safeParse(name);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error, 'name') };
  const table = termTable(kind);
  const [row] = await scope.update(table, { name: parsed.data }, eq(table.id, id));
  return row ? { ok: true, value: { id: row.id } } : failure('Tidak ditemukan');
}

/** Hapus kategori/tag; tautannya ke artikel ikut terhapus (artikelnya tetap). */
export async function deleteTerm(scope: SiteScope, kind: TermKind, id: string): Promise<boolean> {
  const table = termTable(kind);
  const removed = await scope.delete(table, eq(table.id, id));
  return removed.length > 0;
}

// ---- Pratinjau -------------------------------------------------------------------------

export interface PreviewPost extends PostDetail {
  locale: Locale;
}

/**
 * Artikel untuk pratinjau (token dari `createPreviewToken`): draf bahasa itu bila ada, selain
 * itu versi terbit. Artikel yang belum terbit memakai waktu sekarang sebagai tanggal.
 */
export async function getPreviewPost(
  scope: SiteScope,
  token: string,
  now: Date,
): Promise<PreviewPost | null> {
  const target = await readPreviewToken(scope, token, now);
  if (target?.kind !== 'post') return null;
  const data = await getPostForEditor(scope, target.id, now);
  if (!data) return null;
  const source = data.drafts[target.locale] ?? data.live[target.locale];
  if (!source) return null;
  const locales = [
    ...new Set([...Object.keys(data.live), ...Object.keys(data.drafts)]),
  ] as Locale[];
  const detail = await buildPostDetail(scope, {
    post: data.post,
    publishedAt: data.post.publishedAt ?? now,
    source,
    locale: target.locale,
    locales,
  });
  return { ...detail, locale: target.locale };
}
