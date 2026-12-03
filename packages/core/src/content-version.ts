/**
 * `content_version` per situs (BLUEPRINT §5). Bagian dari cache key HTML; admin menaikkannya
 * setiap publish sehingga cache lama otomatis tidak terpakai.
 * Catatan: KV eventually consistent (perubahan bisa butuh hingga ±60 detik di lokasi lain).
 */
import type { SiteId } from '@allweb/db';

export const CONTENT_VERSION_KV_PREFIX = 'site:cv:';

const versionSchema = (raw: string | null): number => {
  const n = raw === null ? 0 : Number(raw);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};

export async function getContentVersion(kv: KVNamespace, siteId: SiteId): Promise<number> {
  return versionSchema(await kv.get(CONTENT_VERSION_KV_PREFIX + siteId));
}

/** Naikkan versi (dipanggil admin saat publish). Mengembalikan versi baru. */
export async function bumpContentVersion(kv: KVNamespace, siteId: SiteId): Promise<number> {
  const next = (await getContentVersion(kv, siteId)) + 1;
  await kv.put(CONTENT_VERSION_KV_PREFIX + siteId, String(next));
  return next;
}
