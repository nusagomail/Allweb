/**
 * Job terjadwal: tutup pesanan toko yang lewat batas bayar di semua situs (ADR 0038).
 * Stok dikembalikan oleh `expireOverdueOrders` (per situs, lewat `forSite`). Idempotent:
 * pesanan yang sudah ditutup oleh halaman publik/admin tidak disentuh lagi.
 */
import { forSite, listSitesWithOverdueOrders, type Db } from '@allweb/db';
import { expireOverdueOrders } from '@allweb/module-shop';

/** Batas per situs per jalan; sisanya ditangani jalan berikutnya (15 menit). */
const PER_SITE_LIMIT = 200;

export interface ExpireRunResult {
  sites: number;
  expired: number;
  failedSites: number;
}

export async function expireAllOverdueOrders(db: Db, now: Date): Promise<ExpireRunResult> {
  const siteIds = await listSitesWithOverdueOrders(db, now);
  let expired = 0;
  let failedSites = 0;
  for (const siteId of siteIds) {
    try {
      expired += await expireOverdueOrders(forSite(db, siteId), now, PER_SITE_LIMIT);
    } catch (error) {
      // Satu situs gagal tidak menghentikan situs lain; dicoba lagi di jalan berikutnya.
      failedSites++;
      console.error(
        JSON.stringify({
          msg: 'kedaluwarsa pesanan gagal',
          site: siteId,
          error: error instanceof Error ? error.message : 'unknown',
        }),
      );
    }
  }
  return { sites: siteIds.length, expired, failedSites };
}
