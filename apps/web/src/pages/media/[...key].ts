/**
 * Menyajikan file media situs dari R2 (ADR 0008). Kunci selalu diawali `<siteId>/`, jadi
 * file situs lain tidak bisa diakses lewat domain situs ini. Kunci unik per unggahan →
 * aman di-cache selamanya.
 */
import { env } from 'cloudflare:workers';

import { SERVABLE_MEDIA_TYPES, mediaKeyForSite } from '@allweb/core';
import type { APIRoute } from 'astro';

const notFound = () =>
  new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=60' } });

export const GET: APIRoute = async ({ params, locals }) => {
  const key = mediaKeyForSite(params['key'] ?? '', locals.site.id);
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
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      // SVG dibuka langsung tidak boleh menjalankan skrip di origin situs.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
};
