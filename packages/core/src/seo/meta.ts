/**
 * Meta SEO per halaman (BLUEPRINT §9): title, description, canonical, hreflang + x-default,
 * Open Graph, Twitter card. Murni data; tema hanya merender (`SeoHead.astro`).
 */
import type { Locale } from '@allweb/db';

import { localizePath, type LocaleSite } from '../i18n';

export interface SeoImage {
  /** URL absolut. */
  url: string;
  width?: number | undefined;
  height?: number | undefined;
  alt: string;
  type?: string | undefined;
}

export interface SeoArticle {
  publishedAt: Date;
  modifiedAt?: Date | undefined;
  section?: string | undefined;
  tags?: readonly string[] | undefined;
}

export interface SeoInput {
  site: LocaleSite & { name: string };
  locale: Locale;
  /** Path tanpa prefix bahasa, selalu diawali '/'. */
  path: string;
  /** Origin kanonik (domain utama situs), mis. `https://contoh.id`. */
  origin: string;
  /** Judul dokumen lengkap (`<title>`). */
  title: string;
  description?: string | null | undefined;
  /** Deskripsi cadangan (deskripsi default situs). */
  fallbackDescription?: string | null | undefined;
  image?: SeoImage | null | undefined;
  type?: 'website' | 'article';
  /** Bahasa yang punya versi halaman ini (default: semua bahasa aktif situs). */
  locales?: readonly Locale[] | undefined;
  /** `false` = noindex (staging/preview atau halaman yang tidak boleh diindeks). */
  indexable: boolean;
  article?: SeoArticle | undefined;
}

export interface SeoMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  alternates: { hreflang: string; href: string }[];
  og: {
    type: 'website' | 'article';
    title: string;
    description: string;
    url: string;
    siteName: string;
    locale: string;
    localeAlternates: string[];
    image: SeoImage | null;
  };
  twitterCard: 'summary' | 'summary_large_image';
  article: {
    publishedTime: string;
    modifiedTime?: string;
    section?: string;
    tags: string[];
  } | null;
}

/** Kode locale Open Graph. */
export const OG_LOCALES: Record<Locale, string> = { id: 'id_ID', en: 'en_US' };

export const DESCRIPTION_MAX = 160;

/** Rapikan spasi dan potong di batas kata (maks. 160 karakter). */
export function clampDescription(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

export const absoluteUrl = (origin: string, path: string): string => new URL(path, origin).href;

export function buildSeo(input: SeoInput): SeoMeta {
  const { site, locale, origin } = input;
  const available = (input.locales ?? site.enabledLocales).filter((l) =>
    site.enabledLocales.includes(l),
  );
  const url = (l: Locale) => absoluteUrl(origin, localizePath(input.path, l, site));
  const canonical = url(locale);

  const alternates =
    available.length > 1
      ? [
          ...available.map((l) => ({ hreflang: l, href: url(l) })),
          {
            hreflang: 'x-default',
            href: url(available.includes(site.defaultLocale) ? site.defaultLocale : locale),
          },
        ]
      : [];

  const description = clampDescription(
    [input.description, input.fallbackDescription]
      .map((d) => d?.trim() ?? '')
      .find((d) => d !== '') ?? site.name,
  );
  const type = input.type ?? 'website';
  const image = input.image ?? null;

  return {
    title: input.title,
    description,
    canonical,
    robots: input.indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
    alternates,
    og: {
      type,
      title: input.title,
      description,
      url: canonical,
      siteName: site.name,
      locale: OG_LOCALES[locale],
      localeAlternates: available.filter((l) => l !== locale).map((l) => OG_LOCALES[l]),
      image,
    },
    twitterCard: image ? 'summary_large_image' : 'summary',
    article: input.article
      ? {
          publishedTime: input.article.publishedAt.toISOString(),
          ...(input.article.modifiedAt
            ? { modifiedTime: input.article.modifiedAt.toISOString() }
            : {}),
          ...(input.article.section ? { section: input.article.section } : {}),
          tags: [...(input.article.tags ?? [])],
        }
      : null,
  };
}
