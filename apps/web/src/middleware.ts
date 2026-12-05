/**
 * Alur request BLUEPRINT §5 langkah 1–3: normalisasi hostname (www → 301),
 * tenant resolver (hostname → situs; tak dikenal / nonaktif → 404 generik),
 * lalu locale dari path (`/` = bahasa default situs, `/en/...` = bahasa lain).
 * Langkah 4–5: edge cache HTML (lib/edge-cache.ts, ADR 0013).
 * Langkah 6: security headers di SETIAP respons, termasuk 404 & redirect (ADR 0012).
 */
import {
  decideHost,
  decideLocale,
  DOMAIN_CHECK_PATH,
  getContentVersion,
  resolveTenant,
  withSecurityHeaders,
} from '@allweb/core';
import { createDb } from '@allweb/db';
import type { APIContext, MiddlewareNext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';

import { chatAvailable } from './lib/chat';
import { withEdgeCache } from './lib/edge-cache';
import { liveChatWidget } from './lib/live-chat';

const NOT_FOUND_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>404</title></head><body><h1>404</h1><p>Situs tidak ditemukan.</p></body></html>`;

const notFound = (): Response =>
  new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });

/** Path lebih panjang dari ini tidak mungkin konten sah; tolak sebelum menyentuh database. */
const MAX_PATH_LENGTH = 1024;

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await handle(context, next);
  return withSecurityHeaders(response, { https: context.url.protocol === 'https:' });
});

async function handle(context: APIContext, next: MiddlewareNext): Promise<Response> {
  if (context.url.pathname.length > MAX_PATH_LENGTH) return notFound();
  const host = decideHost(context.url);
  if (host.kind === 'redirect') return context.redirect(host.location, 301);
  if (host.kind === 'invalid') return notFound();

  const site = await resolveTenant(host.hostname, { db: createDb(env.DB), kv: env.CACHE });
  // Cek koneksi domain dari admin (ADR 0018): berlaku juga untuk situs draf.
  if (site && context.url.pathname === DOMAIN_CHECK_PATH) {
    return new Response(site.id, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (site?.status !== 'active') return notFound();

  const lang = decideLocale(context.url, site);
  if (lang.kind === 'redirect') return context.redirect(lang.location, 301);

  context.locals.site = site;
  context.locals.locale = lang.locale;
  context.locals.path = lang.path;
  context.locals.chat = chatAvailable(site);
  context.locals.liveChat = liveChatWidget(site, lang.locale);
  context.locals.contentVersion = await getContentVersion(env.CACHE, site.id);
  // Langkah 4–5: edge cache HTML (ADR 0013).
  return withEdgeCache(
    {
      request: context.request,
      url: context.url,
      site,
      contentVersion: context.locals.contentVersion,
      waitUntil: (task) => {
        context.locals.cfContext.waitUntil(task);
      },
    },
    () => next(),
  );
}
