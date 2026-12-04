/**
 * Alamat situs publik dari admin. Di tes E2E (`APP_ENV=test`) situs lokal berjalan di port
 * lain, jadi template origin bisa diganti lewat `PREVIEW_ORIGIN_TEMPLATE` (mis.
 * `http://{host}:4329`). Di Cloudflare selalu `https://<domain utama>`.
 */
import { env } from 'cloudflare:workers';

export function siteOrigin(host: string): string {
  const template: unknown = Reflect.get(env, 'PREVIEW_ORIGIN_TEMPLATE');
  const appEnv: string = env.APP_ENV;
  if (appEnv === 'test' && typeof template === 'string' && template.includes('{host}')) {
    return template.replace('{host}', host);
  }
  return `https://${host}`;
}
