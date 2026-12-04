/**
 * Buka pratinjau: buat token berumur pendek lalu alihkan ke situs publik
 * (`/preview/<token>`), yang merender draf dengan tema asli (ADR 0015, 0016).
 */
import { createPreviewToken } from '@allweb/core';
import { findPrimaryHostname, localeSchema } from '@allweb/db';
import type { APIContext } from 'astro';

import { blogEnabled, loadSite } from './site';
import { siteOrigin } from './site-urls';

export async function previewRedirect(
  { params, url }: Pick<APIContext, 'params' | 'url'>,
  kind: 'page' | 'post',
): Promise<Response> {
  const loaded = await loadSite(params['slug']);
  if (!loaded || (kind === 'post' && !blogEnabled(loaded.site))) {
    return new Response('Situs tidak ditemukan', { status: 404 });
  }
  const locale = localeSchema.safeParse(url.searchParams.get('lang') ?? loaded.site.defaultLocale);
  if (!locale.success) return new Response('Bahasa tidak valid', { status: 400 });

  const host = await findPrimaryHostname(loaded.db, loaded.site.id);
  if (!host) return new Response('Situs belum punya domain utama', { status: 409 });
  const token = await createPreviewToken(
    loaded.scope,
    { kind, id: params['id'] ?? '', locale: locale.data },
    new Date(),
  );
  if (!token) return new Response('Konten tidak ditemukan', { status: 404 });
  return new Response(null, {
    status: 303,
    headers: { location: `${siteOrigin(host)}/preview/${token}` },
  });
}
