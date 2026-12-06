import { createDb, forSite, getSiteBySlug, type Db, type Site, type SiteScope } from '@allweb/db';
import { env } from 'cloudflare:workers';

/** Situs dari parameter URL `[slug]` + scope query-nya. `null` = tidak ada (→ 404). */
export async function loadSite(
  slug: string | undefined,
): Promise<{ db: Db; site: Site; scope: SiteScope } | null> {
  const db = createDb(env.DB);
  const site = await getSiteBySlug(db, slug ?? '');
  return site ? { db, site, scope: forSite(db, site.id) } : null;
}

/** Modul toko aktif untuk situs ini (`sites.modules.shop`, ADR 0034). */
export { shopModuleEnabled as shopEnabled } from '@allweb/module-shop';

/** Modul blog aktif untuk situs ini (`sites.modules.blog`). */
export const blogEnabled = (site: Site): boolean => site.modules['blog'] === true;
