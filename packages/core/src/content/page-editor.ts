/**
 * Alur draf → pratinjau → terbit untuk halaman (BLUEPRINT §7 & §12, ADR 0015).
 *
 * - Admin menyimpan perubahan di `page_drafts`; situs publik tetap membaca `page_translations`.
 * - "Terbitkan" menyalin semua draf halaman ke `page_translations`, lalu menghapus drafnya.
 *   Pemanggil (admin) menaikkan `content_version` supaya edge cache lama tidak terpakai.
 * - Pratinjau memakai token acak berumur pendek; yang disimpan hanya hash-nya.
 *
 * Semua query lewat `SiteScope` (`forSite`), jadi tidak bisa menyentuh situs lain.
 */
import { parseBlock, type Block } from '@allweb/blocks';
import {
  contentSlugSchema,
  localeSchema,
  media,
  pageDrafts,
  pageTranslations,
  pages,
  type Locale,
  type Page,
  type PageDraft,
  type PageTranslation,
  type SiteScope,
} from '@allweb/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import {
  oneLine,
  optionalText,
  readPreviewToken,
  zodIssues,
  type FieldIssue,
  type ValidationResult,
} from './editing';
import type { PublishedPage } from './pages';

// ---- Validasi ---------------------------------------------------------------------

export const pageDraftInputSchema = z.object({
  title: oneLine(200).min(1, 'Judul wajib diisi'),
  seoTitle: optionalText(oneLine(120)).default(null),
  seoDescription: optionalText(z.string().trim().max(300)).default(null),
  blocks: z.array(z.unknown()).max(60, 'Maksimal 60 blok per halaman'),
});
export type PageDraftInput = z.input<typeof pageDraftInputSchema>;

/** Validasi isi draf: setiap blok lewat `parseBlock` (ADR 0007), ID unik, media milik situs. */
export async function validatePageDraft(
  scope: SiteScope,
  input: unknown,
): Promise<
  ValidationResult<{
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    blocks: Block[];
  }>
> {
  const parsed = pageDraftInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };

  const issues: FieldIssue[] = [];
  const blocks: Block[] = [];
  /** Posisi tiap blok valid di input asli (untuk path galat yang tepat). */
  const inputIndex: number[] = [];
  const ids = new Set<string>();
  parsed.data.blocks.forEach((raw, index) => {
    try {
      const block = parseBlock(raw);
      if (ids.has(block.id)) {
        issues.push({ path: `blocks.${String(index)}`, message: `ID blok ganda: ${block.id}` });
        return;
      }
      ids.add(block.id);
      blocks.push(block);
      inputIndex.push(index);
    } catch (err) {
      if (err instanceof z.ZodError) issues.push(...zodIssues(err, `blocks.${String(index)}`));
      else issues.push({ path: `blocks.${String(index)}`, message: (err as Error).message });
    }
  });

  // Gambar/video harus dari media library situs ini (bukan id acak / milik situs lain), dan
  // jenisnya cocok: isian `video` hanya video, isian gambar hanya gambar.
  const mediaIds = [...new Set(blocks.flatMap((b) => mediaRefs(b).map((r) => r.id)))];
  if (mediaIds.length > 0) {
    const found = await scope.findMany(media, inArray(media.id, mediaIds));
    const mimes = new Map(found.map((m) => [m.id, m.mime]));
    blocks.forEach((block, index) => {
      for (const ref of mediaRefs(block)) {
        const mime = mimes.get(ref.id);
        const path = `blocks.${String(inputIndex[index] ?? index)}`;
        if (mime === undefined) {
          issues.push({
            path,
            message: `${ref.kind === 'video' ? 'Video' : 'Gambar'} tidak ditemukan: ${ref.id}`,
          });
        } else if (mime.startsWith('video/') !== (ref.kind === 'video')) {
          issues.push({
            path,
            message: ref.kind === 'video' ? 'Pilih file video' : 'Pilih file gambar, bukan video',
          });
        }
      }
    });
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: { ...parsed.data, blocks } };
}

/**
 * Semua mediaId di dalam satu blok (cari rekursif properti `mediaId`). Objek di bawah kunci
 * `video` merujuk video; selain itu gambar.
 */
function mediaRefs(block: Block): { id: string; kind: 'image' | 'video' }[] {
  const out: { id: string; kind: 'image' | 'video' }[] = [];
  const walk = (v: unknown, parentKey: string) => {
    if (Array.isArray(v)) {
      for (const item of v) walk(item, parentKey);
    } else if (v && typeof v === 'object') {
      for (const [k, child] of Object.entries(v)) {
        if (k === 'mediaId' && typeof child === 'string') {
          out.push({ id: child, kind: parentKey === 'video' ? 'video' : 'image' });
        } else walk(child, k);
      }
    }
  };
  walk(block.data, '');
  return out;
}

// ---- Daftar & baca ----------------------------------------------------------------

export type AdminPageState = 'draft' | 'published' | 'changed' | 'scheduled';

export interface AdminPageRow {
  id: string;
  slug: string;
  state: AdminPageState;
  /** Judul per bahasa (draf diutamakan, lalu versi terbit). */
  titles: Partial<Record<Locale, string>>;
  liveLocales: Locale[];
  draftLocales: Locale[];
  updatedAt: Date;
}

function pageState(page: Page, draftCount: number, now: Date): AdminPageState {
  if (page.status !== 'published') return 'draft';
  if (draftCount > 0) return 'changed';
  if (page.publishedAt && page.publishedAt > now) return 'scheduled';
  return 'published';
}

export async function listPagesForAdmin(scope: SiteScope, now: Date): Promise<AdminPageRow[]> {
  const [list, live, drafts] = await Promise.all([
    scope.findMany(pages, undefined, { orderBy: asc(pages.slug) }),
    scope.findMany(pageTranslations),
    scope.findMany(pageDrafts),
  ]);
  return list.map((page) => {
    const trs = live.filter((t) => t.pageId === page.id);
    const drs = drafts.filter((d) => d.pageId === page.id);
    const titles: Partial<Record<Locale, string>> = {};
    for (const t of trs) titles[t.locale] = t.title;
    for (const d of drs) titles[d.locale] = d.title;
    const updated = Math.max(
      page.updatedAt.getTime(),
      ...trs.map((t) => t.updatedAt.getTime()),
      ...drs.map((d) => d.updatedAt.getTime()),
    );
    return {
      id: page.id,
      slug: page.slug,
      state: pageState(page, drs.length, now),
      titles,
      liveLocales: trs.map((t) => t.locale),
      draftLocales: drs.map((d) => d.locale),
      updatedAt: new Date(updated),
    };
  });
}

export interface PageEditorData {
  page: Page;
  state: AdminPageState;
  live: Partial<Record<Locale, PageTranslation>>;
  drafts: Partial<Record<Locale, PageDraft>>;
}

export async function getPageForEditor(
  scope: SiteScope,
  pageId: string,
  now: Date,
): Promise<PageEditorData | null> {
  const page = await scope.findFirst(pages, eq(pages.id, pageId));
  if (!page) return null;
  const [trs, drs] = await Promise.all([
    scope.findMany(pageTranslations, eq(pageTranslations.pageId, pageId)),
    scope.findMany(pageDrafts, eq(pageDrafts.pageId, pageId)),
  ]);
  const live: Partial<Record<Locale, PageTranslation>> = {};
  for (const t of trs) live[t.locale] = t;
  const drafts: Partial<Record<Locale, PageDraft>> = {};
  for (const d of drs) drafts[d.locale] = d;
  return { page, state: pageState(page, drs.length, now), live, drafts };
}

// ---- Tulis ------------------------------------------------------------------------

export const createPageInputSchema = z.object({
  slug: contentSlugSchema,
  title: oneLine(200).min(1, 'Judul wajib diisi'),
  locale: localeSchema,
});

export async function createPage(
  scope: SiteScope,
  input: unknown,
  actor: string,
): Promise<ValidationResult<Page>> {
  const parsed = createPageInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const { slug, title, locale } = parsed.data;
  if (await scope.findFirst(pages, eq(pages.slug, slug))) {
    return { ok: false, issues: [{ path: 'slug', message: 'Alamat (slug) ini sudah dipakai' }] };
  }
  const [page] = await scope.insert(pages, { id: crypto.randomUUID(), slug, status: 'draft' });
  if (!page) throw new Error('Gagal membuat halaman');
  await scope.insert(pageDrafts, { pageId: page.id, locale, title, blocks: [], updatedBy: actor });
  return { ok: true, value: page };
}

/** Simpan draf satu bahasa (membuat atau mengganti). */
export async function savePageDraft(
  scope: SiteScope,
  pageId: string,
  locale: Locale,
  input: unknown,
  actor: string,
): Promise<ValidationResult<PageDraft>> {
  if (!(await scope.findFirst(pages, eq(pages.id, pageId)))) {
    return { ok: false, issues: [{ path: '', message: 'Halaman tidak ditemukan' }] };
  }
  const result = await validatePageDraft(scope, input);
  if (!result.ok) return result;
  const values = { ...result.value, updatedBy: actor, updatedAt: new Date() };
  const where = and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.locale, locale));
  const [updated] = await scope.update(pageDrafts, values, where);
  if (updated) return { ok: true, value: updated };
  const [inserted] = await scope.insert(pageDrafts, { pageId, locale, ...values });
  if (!inserted) throw new Error('Gagal menyimpan draf');
  return { ok: true, value: inserted };
}

/** Buang draf satu bahasa. `true` bila ada yang dihapus. */
export async function discardPageDraft(
  scope: SiteScope,
  pageId: string,
  locale: Locale,
): Promise<boolean> {
  const removed = await scope.delete(
    pageDrafts,
    and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.locale, locale)),
  );
  return removed.length > 0;
}

/** Ganti slug: hanya untuk halaman yang belum pernah terbit (URL publik belum ada). */
export async function changePageSlug(
  scope: SiteScope,
  pageId: string,
  slug: unknown,
): Promise<ValidationResult<Page>> {
  const parsed = contentSlugSchema.safeParse(slug);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error, 'slug') };
  const page = await scope.findFirst(pages, eq(pages.id, pageId));
  if (!page) return { ok: false, issues: [{ path: '', message: 'Halaman tidak ditemukan' }] };
  if (page.status === 'published' || page.publishedAt) {
    return {
      ok: false,
      issues: [{ path: 'slug', message: 'Alamat halaman yang sudah terbit tidak bisa diubah' }],
    };
  }
  if (parsed.data === page.slug) return { ok: true, value: page };
  if (await scope.findFirst(pages, eq(pages.slug, parsed.data))) {
    return { ok: false, issues: [{ path: 'slug', message: 'Alamat (slug) ini sudah dipakai' }] };
  }
  const [updated] = await scope.update(
    pages,
    { slug: parsed.data, updatedAt: new Date() },
    eq(pages.id, pageId),
  );
  if (!updated) throw new Error('Gagal mengubah slug');
  return { ok: true, value: updated };
}

export interface PublishResult {
  page: Page;
  /** Bahasa yang isinya berubah karena terbit ini. */
  locales: Locale[];
}

/**
 * Terbitkan semua draf halaman. Langkahnya idempoten (aman diulang bila terputus):
 * salin draf → terjemahan terbit, set status terbit, lalu hapus draf.
 */
export async function publishPage(
  scope: SiteScope,
  pageId: string,
  now: Date,
): Promise<ValidationResult<PublishResult>> {
  const data = await getPageForEditor(scope, pageId, now);
  if (!data) return { ok: false, issues: [{ path: '', message: 'Halaman tidak ditemukan' }] };
  const drafts = Object.values(data.drafts);
  if (drafts.length === 0 && data.page.status === 'published') {
    return { ok: false, issues: [{ path: '', message: 'Tidak ada perubahan untuk diterbitkan' }] };
  }
  if (drafts.length === 0 && Object.keys(data.live).length === 0) {
    return { ok: false, issues: [{ path: '', message: 'Halaman belum punya isi' }] };
  }
  // Validasi ulang: draf lama bisa jadi tidak valid lagi (mis. gambar dihapus).
  for (const draft of drafts) {
    const check = await validatePageDraft(scope, draft);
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
      blocks: draft.blocks,
      seoTitle: draft.seoTitle,
      seoDescription: draft.seoDescription,
      updatedAt: now,
    };
    const where = and(
      eq(pageTranslations.pageId, pageId),
      eq(pageTranslations.locale, draft.locale),
    );
    const [updated] = await scope.update(pageTranslations, values, where);
    if (!updated) await scope.insert(pageTranslations, { pageId, locale: draft.locale, ...values });
  }
  const [page] = await scope.update(
    pages,
    { status: 'published', publishedAt: data.page.publishedAt ?? now, updatedAt: now },
    eq(pages.id, pageId),
  );
  if (!page) throw new Error('Gagal menerbitkan halaman');
  await scope.delete(pageDrafts, eq(pageDrafts.pageId, pageId));
  return { ok: true, value: { page, locales: drafts.map((d) => d.locale) } };
}

// ---- Pratinjau ------------------------------------------------------------------

export interface PreviewPage extends PublishedPage {
  locale: Locale;
}

/**
 * Isi halaman untuk pratinjau: draf bahasa itu bila ada, selain itu versi terbit.
 * Token salah / kedaluwarsa / milik situs lain → null.
 */
export async function getPreviewPage(
  scope: SiteScope,
  token: string,
  now: Date,
): Promise<PreviewPage | null> {
  const row = await readPreviewToken(scope, token, now);
  if (row?.kind !== 'page') return null;
  const data = await getPageForEditor(scope, row.id, now);
  if (!data) return null;
  const source = data.drafts[row.locale] ?? data.live[row.locale];
  if (!source) return null;
  const locales = [
    ...new Set([...Object.keys(data.live), ...Object.keys(data.drafts)]),
  ] as Locale[];
  return {
    id: data.page.id,
    slug: data.page.slug,
    locale: row.locale,
    title: source.title,
    blocks: source.blocks,
    seoTitle: source.seoTitle,
    seoDescription: source.seoDescription,
    ogImageId: data.live[row.locale]?.ogImageId ?? null,
    updatedAt: source.updatedAt,
    locales,
  };
}
