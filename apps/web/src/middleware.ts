/**
 * Alur request BLUEPRINT §5 langkah 1–2: normalisasi hostname (www → 301),
 * lalu tenant resolver (hostname → situs). Situs tak dikenal / nonaktif → 404 generik.
 */
import { decideHost, getContentVersion, resolveTenant } from '@allweb/core';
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

  context.locals.site = site;
  context.locals.contentVersion = await getContentVersion(env.CACHE, site.id);
  return next();
});
