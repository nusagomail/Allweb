/**
 * Query LINTAS-TENANT (platform). Ini satu-satunya tempat yang boleh membaca
 * tabel tanpa filter site_id: tabel `sites` itu sendiri dan pencarian domain
 * untuk tenant resolver. Semua query konten wajib lewat `forSite()`.
 */
import { and, asc, eq } from 'drizzle-orm';

import type { Db } from './client';
import { newId, type SiteId } from './ids';
import { domains, sites, type Site } from './schema';
import { createSiteInputSchema, hostnameSchema, type CreateSiteInput } from './validation';

/** Cari situs pemilik hostname. Mengembalikan null jika tidak terdaftar. */
export async function findSiteByHostname(db: Db, hostname: string): Promise<Site | null> {
  const parsed = hostnameSchema.safeParse(hostname);
  if (!parsed.success) return null;

  const rows = await db
    .select({ site: sites })
    .from(domains)
    .innerJoin(sites, eq(domains.siteId, sites.id))
    .where(eq(domains.hostname, parsed.data))
    .limit(1);
  return rows[0]?.site ?? null;
}

/** Hostname utama situs (`domains.is_primary`), untuk URL kanonik. */
export async function findPrimaryHostname(db: Db, siteId: SiteId): Promise<string | null> {
  const rows = await db
    .select({ hostname: domains.hostname })
    .from(domains)
    .where(and(eq(domains.siteId, siteId), eq(domains.isPrimary, true)))
    .limit(1);
  return rows[0]?.hostname ?? null;
}

export async function getSiteById(db: Db, siteId: SiteId): Promise<Site | null> {
  const rows = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  return rows[0] ?? null;
}

export async function listSites(db: Db): Promise<Site[]> {
  return db.select().from(sites).orderBy(asc(sites.name));
}

/** Buat situs baru (input divalidasi Zod). */
export async function createSite(db: Db, input: CreateSiteInput): Promise<Site> {
  const data = createSiteInputSchema.parse(input);
  const [site] = await db
    .insert(sites)
    .values({ id: newId() as SiteId, ...data })
    .returning();
  if (!site) throw new Error('Gagal membuat situs');
  return site;
}
