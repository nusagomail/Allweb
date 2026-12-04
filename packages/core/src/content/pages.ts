/**
 * Halaman situs dari database (BLUEPRINT §6). Beranda = halaman ber-slug `home` di `/`.
 * Halaman tampil bila `published`, `published_at` kosong atau ≤ sekarang, dan punya
 * terjemahan di bahasa yang diminta.
 */
import { pageTranslations, pages, type Locale, type SiteScope } from '@allweb/db';
import { and, asc, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';

export const HOME_SLUG = 'home';

/** Path (tanpa prefix bahasa) → slug halaman, atau null bila bukan URL halaman. */
export function pageSlugFromPath(path: string): string | null {
  if (path === '/') return HOME_SLUG;
  const m = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  const slug = m?.[1];
  // /home tidak dilayani: beranda hanya punya satu URL, yaitu `/`.
  if (!slug || slug === HOME_SLUG || slug.length > 120) return null;
  return slug;
}

export const pagePath = (slug: string) => (slug === HOME_SLUG ? '/' : `/${slug}`);

export interface PublishedPage {
  id: string;
  slug: string;
  title: string;
  /** Belum divalidasi; lewatkan ke `parseBlocks()`. */
  blocks: unknown;
  seoTitle: string | null;
  seoDescription: string | null;
  /** Gambar Open Graph pilihan (media id) untuk bahasa ini. */
  ogImageId: string | null;
  /** Perubahan terakhir halaman atau terjemahan ini. */
  updatedAt: Date;
  locales: Locale[];
}

export async function getPage(
  scope: SiteScope,
  opts: { slug: string; locale: Locale; now: Date },
): Promise<PublishedPage | null> {
  const page = await scope.findFirst(
    pages,
    and(
      eq(pages.slug, opts.slug),
      eq(pages.status, 'published'),
      or(isNull(pages.publishedAt), lte(pages.publishedAt, opts.now)),
    ),
  );
  if (!page) return null;
  const translations = await scope.findMany(pageTranslations, eq(pageTranslations.pageId, page.id));
  const tr = translations.find((t) => t.locale === opts.locale);
  if (!tr) return null;
  return {
    id: page.id,
    slug: page.slug,
    title: tr.title,
    blocks: tr.blocks,
    seoTitle: tr.seoTitle,
    seoDescription: tr.seoDescription,
    ogImageId: tr.ogImageId,
    updatedAt: new Date(Math.max(page.updatedAt.getTime(), tr.updatedAt.getTime())),
    locales: translations.map((t) => t.locale),
  };
}

export interface SitemapPage {
  slug: string;
  updatedAt: Date;
  locales: Locale[];
}

async function publishedPagesWithTranslations(scope: SiteScope, now: Date) {
  const list = await scope.findMany(
    pages,
    and(eq(pages.status, 'published'), or(isNull(pages.publishedAt), lte(pages.publishedAt, now))),
    { orderBy: asc(pages.slug) },
  );
  if (list.length === 0) return [];
  const translations = await scope.findMany(
    pageTranslations,
    inArray(
      pageTranslations.pageId,
      list.map((p) => p.id),
    ),
  );
  return list.map((page) => ({ page, trs: translations.filter((t) => t.pageId === page.id) }));
}

/** Semua halaman yang tampil publik (untuk sitemap), dengan bahasa yang tersedia. */
export async function listPagesForSitemap(scope: SiteScope, now: Date): Promise<SitemapPage[]> {
  return (await publishedPagesWithTranslations(scope, now)).flatMap(({ page, trs }) => {
    if (trs.length === 0) return [];
    const updated = Math.max(page.updatedAt.getTime(), ...trs.map((t) => t.updatedAt.getTime()));
    return [{ slug: page.slug, updatedAt: new Date(updated), locales: trs.map((t) => t.locale) }];
  });
}

export interface LlmsPage {
  slug: string;
  title: string;
  description: string | null;
}

/** Halaman publik dalam satu bahasa (untuk `llms.txt`): beranda dulu, lalu urut slug. */
export async function listPagesForLlms(
  scope: SiteScope,
  locale: Locale,
  now: Date,
): Promise<LlmsPage[]> {
  const out = (await publishedPagesWithTranslations(scope, now)).flatMap(({ page, trs }) => {
    const tr = trs.find((t) => t.locale === locale);
    return tr ? [{ slug: page.slug, title: tr.title, description: tr.seoDescription }] : [];
  });
  return [...out.filter((p) => p.slug === HOME_SLUG), ...out.filter((p) => p.slug !== HOME_SLUG)];
}

/** Waktu terbit halaman terjadwal berikutnya (untuk umur edge cache, ADR 0013). */
export async function nextScheduledPage(scope: SiteScope, now: Date): Promise<Date | null> {
  const [next] = await scope.findMany(
    pages,
    and(eq(pages.status, 'published'), gt(pages.publishedAt, now)),
    { orderBy: asc(pages.publishedAt), limit: 1 },
  );
  return next?.publishedAt ?? null;
}
