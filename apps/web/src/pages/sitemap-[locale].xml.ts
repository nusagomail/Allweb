/**
 * Sitemap satu bahasa: halaman, beranda blog, artikel, katalog & produk toko yang tampil di bahasa itu,
 * masing-masing dengan alternatif hreflang (BLUEPRINT §8–9).
 */
import { env } from 'cloudflare:workers';

import {
  absoluteUrl,
  canonicalOrigin,
  listPagesForSitemap,
  localizePath,
  pagePath,
  urlsetXml,
  type Locale,
  type SitemapEntry,
} from '@allweb/core';
import { createDb, forSite, localeSchema } from '@allweb/db';
import { blogPath, listPostsForSitemap } from '@allweb/module-blog';
import { listProductsForSitemap, shopModuleEnabled, shopPath } from '@allweb/module-shop';
import type { APIRoute } from 'astro';

const notFound = () => new Response('Not found', { status: 404 });

export const GET: APIRoute = async ({ locals, params, url }) => {
  const { site } = locals;
  const parsed = localeSchema.safeParse(params['locale']);
  if (!parsed.success || !site.enabledLocales.includes(parsed.data)) return notFound();
  const locale = parsed.data;

  const origin = canonicalOrigin(site, url);
  const scope = forSite(createDb(env.DB), site.id);
  const now = new Date();
  const blogEnabled = site.modules['blog'] === true;
  const [pageList, postList, productList] = await Promise.all([
    listPagesForSitemap(scope, now),
    blogEnabled ? listPostsForSitemap(scope, now) : Promise.resolve([]),
    shopModuleEnabled(site) ? listProductsForSitemap(scope, now) : Promise.resolve([]),
  ]);

  const entry = (path: string, locales: readonly Locale[], lastmod?: Date): SitemapEntry => {
    const available = locales.filter((l) => site.enabledLocales.includes(l));
    const href = (l: Locale) => absoluteUrl(origin, localizePath(path, l, site));
    return {
      loc: href(locale),
      lastmod,
      alternates:
        available.length > 1
          ? [
              ...available.map((l) => ({ hreflang: l, href: href(l) })),
              {
                hreflang: 'x-default',
                href: href(available.includes(site.defaultLocale) ? site.defaultLocale : locale),
              },
            ]
          : [],
    };
  };

  const entries: SitemapEntry[] = pageList
    .filter((p) => p.locales.includes(locale))
    .map((p) => entry(pagePath(p.slug), p.locales, p.updatedAt));
  const posts = postList.filter((p) => p.locales.includes(locale));
  if (posts.length > 0) {
    const blogLocales = site.enabledLocales.filter((l) =>
      postList.some((p) => p.locales.includes(l)),
    );
    entries.push(entry(blogPath({ kind: 'index', page: 1 }), blogLocales, posts[0]?.updatedAt));
    for (const p of posts) {
      entries.push(entry(blogPath({ kind: 'post', slug: p.slug }), p.locales, p.updatedAt));
    }
  }

  const products = productList.filter((p) => p.locales.includes(locale));
  if (products.length > 0) {
    const shopLocales = site.enabledLocales.filter((l) =>
      productList.some((p) => p.locales.includes(l)),
    );
    const latest = Math.max(...products.map((p) => p.updatedAt.getTime()));
    entries.push(entry(shopPath({ kind: 'index', page: 1 }), shopLocales, new Date(latest)));
    for (const p of products) {
      entries.push(entry(shopPath({ kind: 'product', slug: p.slug }), p.locales, p.updatedAt));
    }
  }

  return new Response(urlsetXml(entries), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
