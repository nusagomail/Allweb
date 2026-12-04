/**
 * Lapis kedua keamanan admin (BLUEPRINT §11, ADR 0014). Cloudflare Access di edge memblokir
 * pengunjung tanpa login; middleware ini memverifikasi ulang JWT Access di setiap request.
 * Gagal tertutup: tanpa konfigurasi atau token valid → 403.
 * Setiap respons: `no-store`, `noindex`, dan security headers yang sama dengan situs publik.
 */
import { accessConfigSchema, testKeysFromEnv, verifyAccessRequest } from '@allweb/auth';
import { withSecurityHeaders } from '@allweb/core/security';
import type { APIContext, MiddlewareNext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';

import { ADMIN_THEME_COOKIE, parseAdminTheme } from './lib/theme';

const plain = (status: number, body: string): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await handle(context, next);
  const secured = withSecurityHeaders(response, { https: context.url.protocol === 'https:' });
  secured.headers.set('cache-control', 'no-store');
  secured.headers.set('x-robots-tag', 'noindex, nofollow');
  return secured;
});

async function handle(context: APIContext, next: MiddlewareNext): Promise<Response> {
  const user = await identify(context.request);
  if (!user) return plain(403, 'Forbidden');
  context.locals.user = user;

  // Perubahan data hanya dari halaman admin sendiri (lapis CSRF di atas cookie Access).
  if (!['GET', 'HEAD'].includes(context.request.method)) {
    if (context.request.headers.get('origin') !== context.url.origin) {
      return plain(403, 'Origin tidak diizinkan');
    }
  }

  context.locals.theme = parseAdminTheme(context.cookies.get(ADMIN_THEME_COOKIE)?.value);
  return next();
}

async function identify(request: Request): Promise<App.Locals['user'] | null> {
  // `astro dev` di laptop tidak lewat Cloudflare Access.
  if (import.meta.env.DEV) return { sub: 'dev', email: 'dev@localhost.test' };

  const config = accessConfigSchema.safeParse({
    teamDomain: env.ACCESS_TEAM_DOMAIN,
    audience: env.ACCESS_AUD,
  });
  if (!config.success) return null;

  const keys = testKeysFromEnv(env.APP_ENV, Reflect.get(env, 'ACCESS_TEST_JWKS'));
  return verifyAccessRequest(request, config.data, keys ? { keys } : {});
}
