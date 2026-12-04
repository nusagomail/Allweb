/**
 * Tenant resolver (BLUEPRINT §5 langkah 1–2): hostname → situs.
 *
 * Urutan pencarian: memori isolate (TTL pendek) → KV (`CACHE`) → D1.
 * Hasil "tidak ditemukan" juga di-cache sebentar supaya hostname asing tidak membebani D1.
 */
import {
  findPrimaryHostname,
  findSiteByHostname,
  hostnameSchema,
  localeSchema,
  siteIdSchema,
  type Db,
} from '@allweb/db';
import { z } from 'zod';

/** Data situs yang dibutuhkan untuk merender (subset tabel `sites`, aman di-cache). */
export const resolvedSiteSchema = z.object({
  id: siteIdSchema,
  slug: z.string(),
  name: z.string(),
  themeSlug: z.string(),
  defaultLocale: localeSchema,
  enabledLocales: z.array(localeSchema).min(1),
  status: z.enum(['draft', 'active', 'disabled']),
  settings: z.record(z.string(), z.unknown()),
  modules: z.record(z.string(), z.unknown()),
  /** Hostname utama (domain kanonik). `null` bila belum ada domain utama. */
  primaryHostname: z.string().nullable(),
  /**
   * Waktu terakhir pengaturan situs diubah (epoch ms). Ikut kunci edge cache HTML, supaya
   * halaman yang dirender dengan data situs lama (cache tenant belum kedaluwarsa) tidak
   * tersimpan di bawah kunci yang sama dengan data barunya (ADR 0017).
   */
  updatedAt: z.number().int().nonnegative(),
});
export type ResolvedSite = z.infer<typeof resolvedSiteSchema>;

const cachedEntrySchema = z.object({ site: resolvedSiteSchema.nullable() });

export const TENANT_KV_PREFIX = 'tenant:host:';
const KV_TTL_FOUND = 300; // detik
const KV_TTL_NOT_FOUND = 60; // minimum KV
const MEMORY_TTL_MS = 30_000;

export type HostDecision =
  { kind: 'ok'; hostname: string } | { kind: 'redirect'; location: string } | { kind: 'invalid' };

/**
 * Normalisasi hostname dari URL request. `www.` selalu diarahkan (301) ke versi tanpa `www.`
 * dengan path & query yang sama.
 */
export function decideHost(url: URL): HostDecision {
  const raw = url.hostname.replace(/\.$/, '');
  const parsed = hostnameSchema.safeParse(raw);
  if (!parsed.success) return { kind: 'invalid' };
  const hostname = parsed.data;

  if (hostname.startsWith('www.')) {
    const target = new URL(url);
    target.hostname = hostname.slice(4);
    return { kind: 'redirect', location: target.toString() };
  }
  return { kind: 'ok', hostname };
}

interface MemoryEntry {
  site: ResolvedSite | null;
  expires: number;
}

export interface TenantDeps {
  db: Db;
  kv: KVNamespace;
  /** Cache memori per isolate. Default: cache global modul. */
  memory?: Map<string, MemoryEntry>;
  now?: () => number;
}

const globalMemory = new Map<string, MemoryEntry>();

export async function resolveTenant(
  hostname: string,
  deps: TenantDeps,
): Promise<ResolvedSite | null> {
  const memory = deps.memory ?? globalMemory;
  const now = (deps.now ?? Date.now)();

  const mem = memory.get(hostname);
  if (mem && mem.expires > now) return mem.site;

  const remember = (site: ResolvedSite | null): ResolvedSite | null => {
    memory.set(hostname, { site, expires: now + MEMORY_TTL_MS });
    return site;
  };

  const key = TENANT_KV_PREFIX + hostname;
  const cached = cachedEntrySchema.safeParse(await deps.kv.get(key, 'json'));
  if (cached.success) return remember(cached.data.site);

  const row = await findSiteByHostname(deps.db, hostname);
  const site = row
    ? resolvedSiteSchema.parse({
        ...row,
        updatedAt: row.updatedAt.getTime(),
        primaryHostname: await findPrimaryHostname(deps.db, row.id),
      })
    : null;
  await deps.kv.put(key, JSON.stringify({ site }), {
    expirationTtl: site ? KV_TTL_FOUND : KV_TTL_NOT_FOUND,
  });
  return remember(site);
}

/**
 * Origin kanonik situs untuk URL absolut (canonical, sitemap, OG): domain utama bila ada,
 * selain itu origin request (mis. URL preview).
 */
export function canonicalOrigin(site: Pick<ResolvedSite, 'primaryHostname'>, url: URL): string {
  if (!site.primaryHostname || site.primaryHostname === url.hostname) return url.origin;
  return `https://${site.primaryHostname}`;
}

/** Panggil dari admin setelah domain/situs berubah. Memori isolate lain kedaluwarsa ≤ 30 detik. */
export async function invalidateTenant(kv: KVNamespace, hostname: string): Promise<void> {
  globalMemory.delete(hostname);
  await kv.delete(TENANT_KV_PREFIX + hostname);
}
