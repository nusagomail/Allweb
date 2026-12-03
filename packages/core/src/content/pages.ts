/**
 * Halaman situs dari database (BLUEPRINT §6). Beranda = halaman ber-slug `home` di `/`.
 * Halaman tampil bila `published`, `published_at` kosong atau ≤ sekarang, dan punya
 * terjemahan di bahasa yang diminta.
 */
import { pageTranslations, pages, type Locale, type SiteScope } from '@allweb/db';
import { and, asc, eq, inArray, isNull, lte, or } from 'drizzle-orm';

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

/** Semua halaman yang tampil publik (untuk sitemap), dengan bahasa yang tersedia. */
export async function listPagesForSitemap(scope: SiteScope, now: Date): Promise<SitemapPage[]> {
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
  return list.flatMap((page) => {
    const trs = translations.filter((t) => t.pageId === page.id);
    if (trs.length === 0) return [];
    const updated = Math.max(page.updatedAt.getTime(), ...trs.map((t) => t.updatedAt.getTime()));
    return [{ slug: page.slug, updatedAt: new Date(updated), locales: trs.map((t) => t.locale) }];
  });
}
