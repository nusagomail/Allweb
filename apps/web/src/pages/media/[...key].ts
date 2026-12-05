/**
 * Menyajikan file media situs dari R2 (ADR 0008, 0024). Kunci selalu diawali `<siteId>/`,
 * jadi file situs lain tidak bisa diakses lewat domain situs ini. Kunci unik per unggahan →
 * aman di-cache selamanya. `Range` didukung supaya video bisa diputar & digeser.
 */
import { env } from 'cloudflare:workers';

import { mediaKeyForSite, serveMediaObject } from '@allweb/core';
import type { APIRoute } from 'astro';

const notFound = () =>
  new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=60' } });

export const GET: APIRoute = async ({ params, locals, request }) => {
  const key = mediaKeyForSite(params['key'] ?? '', locals.site.id);
  if (!key) return notFound();
  const response = await serveMediaObject(
    env.MEDIA,
    key,
    request.headers.get('range'),
    'public, max-age=31536000, immutable',
  );
  return response ?? notFound();
};
