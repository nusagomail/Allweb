/**
 * Kuota harian per situs (ADR 0028), disimpan di KV `CACHE`. KV tidak atomik, jadi ini batas
 * "lunak" (bisa lewat sedikit saat banyak permintaan bersamaan); batas keras ada di AI Gateway
 * (rate limit + batas biaya harian). Hari dihitung UTC, sama dengan reset kuota Workers AI.
 */

export interface QuotaStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

export interface QuotaStatus {
  used: number;
  limit: number;
  remaining: number;
}

/** Tanggal UTC `YYYY-MM-DD`. */
export const utcDay = (now: Date): string => now.toISOString().slice(0, 10);

export const quotaKey = (siteId: string, now: Date): string => `ai:usage:${siteId}:${utcDay(now)}`;

/** Simpan 2 hari: cukup untuk hari berjalan, lalu terhapus sendiri. */
const TTL_SECONDS = 2 * 24 * 60 * 60;

export async function readQuota(
  store: QuotaStore,
  siteId: string,
  limit: number,
  now: Date,
): Promise<QuotaStatus> {
  const raw = await store.get(quotaKey(siteId, now));
  const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
  const used = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  return { used, limit, remaining: Math.max(0, limit - used) };
}

export async function addUsage(
  store: QuotaStore,
  siteId: string,
  limit: number,
  now: Date,
): Promise<QuotaStatus> {
  const current = await readQuota(store, siteId, limit, now);
  const used = current.used + 1;
  await store.put(quotaKey(siteId, now), String(used), { expirationTtl: TTL_SECONDS });
  return { used, limit, remaining: Math.max(0, limit - used) };
}
