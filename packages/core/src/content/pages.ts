/**
 * Halaman situs dari database (BLUEPRINT §6). Beranda = halaman ber-slug `home` di `/`.
 * Halaman tampil bila `published`, `published_at` kosong atau ≤ sekarang, dan punya
 * terjemahan di bahasa yang diminta.
 */
import { pageTranslations, pages, type Locale, type SiteScope } from '@allweb/db';
import { and, eq, isNull, lte, or } from 'drizzle-orm';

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
    locales: translations.map((t) => t.locale),
  };
}
