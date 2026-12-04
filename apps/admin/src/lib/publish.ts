/**
 * Efek samping setelah konten terbit (ADR 0013, 0015): naikkan `content_version` supaya edge
 * cache lama tidak terpakai, lalu kabari IndexNow (hanya production, di latar belakang).
 */
import { bumpContentVersion, localizePath, submitIndexNow, type Locale } from '@allweb/core';
import { createDb, findPrimaryHostname, type Site } from '@allweb/db';
import { env } from 'cloudflare:workers';

export async function afterPublish(
  site: Site,
  paths: { path: string; locale: Locale }[],
  waitUntil: (task: Promise<unknown>) => void,
): Promise<void> {
  await bumpContentVersion(env.CACHE, site.id);
  const appEnv: string = env.APP_ENV;
  if (appEnv !== 'production' || paths.length === 0) return;
  const host = await findPrimaryHostname(createDb(env.DB), site.id);
  if (!host) return;
  // Kolom bahasa situs divalidasi saat disimpan (validation.ts), jadi aman dipersempit.
  const localeSite = {
    defaultLocale: site.defaultLocale as Locale,
    enabledLocales: site.enabledLocales as Locale[],
  };
  const urls = paths.map(
    ({ path, locale }) => `https://${host}${localizePath(path, locale, localeSite)}`,
  );
  waitUntil(
    submitIndexNow({ host, siteId: site.id, urls }).then((ok) => {
      if (!ok) console.warn(JSON.stringify({ msg: 'IndexNow gagal', site: site.id }));
    }),
  );
}
