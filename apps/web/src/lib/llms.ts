/**
 * `llms.txt` per domain & bahasa (BLUEPRINT §9 GEO, ADR 0011): ringkasan situs, info bisnis
 * (E-E-A-T), halaman publik, artikel terbaru, lalu tautan opsional (sitemap, bahasa lain).
 */
import { env } from 'cloudflare:workers';

import {
  absoluteUrl,
  canonicalOrigin,
  createTranslator,
  HOME_SLUG,
  listPagesForLlms,
  llmsTxt,
  localizePath,
  pagePath,
  readSeoSettings,
  type LlmsLink,
  type Locale,
  type ResolvedSite,
} from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import { blogPath, listPosts } from '@allweb/module-blog';
import { listProducts, shopModuleEnabled, shopPath } from '@allweb/module-shop';

/** Batas artikel di llms.txt: cukup untuk konteks, tidak membengkak. */
export const LLMS_MAX_POSTS = 50;

/** Path `llms.txt` untuk satu bahasa: bahasa default di akar, lainnya di `/<kode>/`. */
export const llmsPath = (locale: Locale, site: Pick<ResolvedSite, 'defaultLocale'>): string =>
  locale === site.defaultLocale ? '/llms.txt' : `/${locale}/llms.txt`;

export async function buildLlmsTxt(site: ResolvedSite, locale: Locale, url: URL): Promise<string> {
  const t = createTranslator(locale);
  const origin = canonicalOrigin(site, url);
  const abs = (path: string) => absoluteUrl(origin, localizePath(path, locale, site));
  const scope = forSite(createDb(env.DB), site.id);
  const now = new Date();
  const blogEnabled = site.modules['blog'] === true;

  const [pages, posts, products] = await Promise.all([
    listPagesForLlms(scope, locale, now),
    blogEnabled
      ? listPosts(scope, { locale, now, limit: LLMS_MAX_POSTS }).then((r) => r.items)
      : Promise.resolve([]),
    shopModuleEnabled(site)
      ? listProducts(scope, { locale, now, limit: LLMS_MAX_POSTS }).then((r) => r.items)
      : Promise.resolve([]),
  ]);

  const seo = readSeoSettings(site.settings);
  const org = seo.organization ?? {};
  const details = [
    org.legalName ? `${t('llms.legalName')}: ${org.legalName}` : '',
    org.address ? `${t('llms.address')}: ${org.address}` : '',
    org.telephone ? `${t('llms.phone')}: ${org.telephone}` : '',
    org.email ? `${t('llms.email')}: ${org.email}` : '',
    org.sameAs?.length ? `${t('llms.profiles')}: ${org.sameAs.join(', ')}` : '',
  ];
  const home = pages.find((p) => p.slug === HOME_SLUG);

  const optional: LlmsLink[] = [
    { title: t('llms.sitemap'), url: absoluteUrl(origin, `/sitemap-${locale}.xml`) },
    ...site.enabledLocales
      .filter((l) => l !== locale)
      .map((l) => ({
        title: t('llms.otherLanguage', { language: t(`lang.name.${l}`) }),
        url: absoluteUrl(origin, llmsPath(l, site)),
      })),
  ];

  return llmsTxt({
    title: site.name,
    summary: seo.description?.[locale] ?? home?.description,
    details,
    sections: [
      {
        title: t('llms.pages'),
        links: pages.map((p) => ({
          title: p.title,
          url: abs(pagePath(p.slug)),
          note: p.description,
        })),
      },
      {
        title: t('llms.blog'),
        links: posts.map((p) => ({
          title: p.title,
          url: abs(blogPath({ kind: 'post', slug: p.slug })),
          note: p.excerpt,
        })),
      },
      {
        title: t('llms.shop'),
        links: products.map((p) => ({
          title: p.name,
          url: abs(shopPath({ kind: 'product', slug: p.slug })),
          note: p.summary,
        })),
      },
    ],
    optional,
  });
}

export function llmsResponse(body: string): Response {
  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
