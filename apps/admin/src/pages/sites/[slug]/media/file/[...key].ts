/**
 * Pratinjau file media di admin (gambar & video di media library). Sama ketatnya dengan route
 * publik: kunci wajib milik situs ini, tipe media saja, nosniff, CSP sandbox, `Range` untuk video.
 */
import { mediaKeyForSite, serveMediaObject } from '@allweb/core';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { loadSite } from '../../../../../lib/site';

const notFound = () => new Response('Not found', { status: 404 });

export const GET: APIRoute = async ({ params, request }) => {
  const loaded = await loadSite(params['slug']);
  if (!loaded) return notFound();
  const key = mediaKeyForSite(params['key'] ?? '', loaded.site.id);
  if (!key) return notFound();
  // Middleware admin menimpa cache jadi `no-store`; aman, hanya untuk pratinjau.
  const response = await serveMediaObject(env.MEDIA, key, request.headers.get('range'), 'no-store');
  return response ?? notFound();
};
