/**
 * Sitemap satu bahasa: halaman, beranda blog, dan artikel yang tampil di bahasa itu,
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
  const [pageList, postList] = await Promise.all([
    listPagesForSitemap(scope, now),
    blogEnabled ? listPostsForSitemap(scope, now) : Promise.resolve([]),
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

  return new Response(urlsetXml(entries), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
