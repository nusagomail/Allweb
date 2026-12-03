/**
 * Lapis kedua keamanan admin (BLUEPRINT §11). Cloudflare Access di edge memblokir
 * pengunjung tanpa login; middleware ini memverifikasi ulang JWT Access di setiap request.
 * Gagal tertutup: tanpa konfigurasi atau token valid → 403.
 */
import { accessConfigSchema, verifyAccessRequest } from '@allweb/auth';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';

const forbidden = (): Response =>
  new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } });

export const onRequest = defineMiddleware(async (context, next) => {
  // `astro dev` di laptop tidak lewat Cloudflare Access.
  if (import.meta.env.DEV) {
    context.locals.user = { sub: 'dev', email: 'dev@localhost' };
    return next();
  }

  const config = accessConfigSchema.safeParse({
    teamDomain: env.ACCESS_TEAM_DOMAIN,
    audience: env.ACCESS_AUD,
  });
  if (!config.success) return forbidden();

  const user = await verifyAccessRequest(context.request, config.data);
  if (!user) return forbidden();

  context.locals.user = user;
  const response = await next();
  response.headers.set('cache-control', 'no-store');
  return response;
});
