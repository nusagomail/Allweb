/**
 * Pratinjau file media di admin (gambar kecil di media library). Sama ketatnya dengan route
 * publik: kunci wajib milik situs ini, tipe gambar saja, nosniff, CSP sandbox untuk SVG.
 */
import { SERVABLE_MEDIA_TYPES, mediaKeyForSite } from '@allweb/core';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { loadSite } from '../../../../../lib/site';

const notFound = () => new Response('Not found', { status: 404 });

export const GET: APIRoute = async ({ params }) => {
  const loaded = await loadSite(params['slug']);
  if (!loaded) return notFound();
  const key = mediaKeyForSite(params['key'] ?? '', loaded.site.id);
  if (!key) return notFound();
  const object = await env.MEDIA.get(key);
  if (!object) return notFound();
  const type = object.httpMetadata?.contentType ?? '';
  if (!(SERVABLE_MEDIA_TYPES as readonly string[]).includes(type)) return notFound();
  return new Response(object.body, {
    headers: {
      'content-type': type,
      'content-length': String(object.size),
      etag: object.httpEtag,
      // Middleware admin menimpa jadi `no-store`; aman, hanya untuk pratinjau.
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
};
