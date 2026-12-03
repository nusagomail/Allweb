/**
 * Alur request BLUEPRINT §5 langkah 1–3: normalisasi hostname (www → 301),
 * tenant resolver (hostname → situs; tak dikenal / nonaktif → 404 generik),
 * lalu locale dari path (`/` = bahasa default situs, `/en/...` = bahasa lain).
 */
import { decideHost, decideLocale, getContentVersion, resolveTenant } from '@allweb/core';
import { createDb } from '@allweb/db';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';

const NOT_FOUND_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>404</title></head><body><h1>404</h1><p>Situs tidak ditemukan.</p></body></html>`;

const notFound = (): Response =>
  new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });

export const onRequest = defineMiddleware(async (context, next) => {
  const host = decideHost(context.url);
  if (host.kind === 'redirect') return context.redirect(host.location, 301);
  if (host.kind === 'invalid') return notFound();

  const site = await resolveTenant(host.hostname, { db: createDb(env.DB), kv: env.CACHE });
  if (site?.status !== 'active') return notFound();

  const lang = decideLocale(context.url, site);
  if (lang.kind === 'redirect') return context.redirect(lang.location, 301);

  context.locals.site = site;
  context.locals.locale = lang.locale;
  context.locals.path = lang.path;
  context.locals.contentVersion = await getContentVersion(env.CACHE, site.id);
  return next();
});
