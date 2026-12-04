/**
 * Buka pratinjau: buat token berumur pendek lalu alihkan ke situs publik
 * (`/preview/<token>`), yang merender draf dengan tema asli (ADR 0015).
 */
import { createPreviewToken } from '@allweb/core';
import { findPrimaryHostname, localeSchema } from '@allweb/db';
import type { APIRoute } from 'astro';

import { loadSite } from '../../../../../lib/site';
import { siteOrigin } from '../../../../../lib/site-urls';

export const GET: APIRoute = async ({ params, url }) => {
  const loaded = await loadSite(params['slug']);
  if (!loaded) return new Response('Situs tidak ditemukan', { status: 404 });
  const locale = localeSchema.safeParse(url.searchParams.get('lang') ?? loaded.site.defaultLocale);
  if (!locale.success) return new Response('Bahasa tidak valid', { status: 400 });

  const host = await findPrimaryHostname(loaded.db, loaded.site.id);
  if (!host) return new Response('Situs belum punya domain utama', { status: 409 });
  const token = await createPreviewToken(loaded.scope, params['id'] ?? '', locale.data, new Date());
  if (!token) return new Response('Halaman tidak ditemukan', { status: 404 });
  return new Response(null, {
    status: 303,
    headers: { location: `${siteOrigin(host)}/preview/${token}` },
  });
};
