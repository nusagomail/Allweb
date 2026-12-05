/**
 * Identitas admin dari JWT Cloudflare Access (ADR 0014). Dipakai middleware Astro dan entry
 * Worker (WebSocket live chat). Gagal tertutup: tanpa konfigurasi atau token valid → `null`.
 */
import { accessConfigSchema, testKeysFromEnv, verifyAccessRequest } from '@allweb/auth';
import { env } from 'cloudflare:workers';

export type AdminUser = App.Locals['user'];

export async function identify(request: Request): Promise<AdminUser | null> {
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
