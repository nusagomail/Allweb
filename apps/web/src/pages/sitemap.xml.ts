/** Indeks sitemap: satu sitemap per bahasa aktif situs (BLUEPRINT §8–9). */
import { canonicalOrigin, sitemapIndexXml } from '@allweb/core';
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ locals, url }) => {
  const origin = canonicalOrigin(locals.site, url);
  const body = sitemapIndexXml(
    locals.site.enabledLocales.map((locale) => ({ loc: `${origin}/sitemap-${locale}.xml` })),
  );
  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
