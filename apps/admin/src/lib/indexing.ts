/**
 * Produser Queue index konten (ADR 0031): setiap konten terbit/berubah, kirim pesan
 * `{ siteId, kind, id }` ke Worker `apps/jobs`, yang memperbarui index Vectorize situs itu.
 * Hanya staging/preview yang punya antrean; di production (dan bila modul AI situs mati)
 * fungsi ini tidak melakukan apa-apa. Kegagalan antrean tidak boleh menggagalkan publish.
 */
import {
  aiModuleEnabled,
  queueDelaySeconds,
  type IndexJob,
  type IndexKind,
} from '@allweb/module-ai';
import { createDb, forSite, pages, posts, type Site } from '@allweb/db';
import { env } from 'cloudflare:workers';

interface IndexQueue {
  sendBatch(messages: { body: IndexJob; delaySeconds?: number }[]): Promise<unknown>;
}

/** Batas pesan per `sendBatch` di Cloudflare Queues. */
const BATCH = 100;

function indexQueue(): IndexQueue | null {
  const vars = env as unknown as Record<string, unknown>;
  const q = vars['INDEX_QUEUE'];
  if (typeof q === 'object' && q !== null && typeof (q as IndexQueue).sendBatch === 'function') {
    return q as IndexQueue;
  }
  // Tes E2E: antrean palsu (pesan dibuang) supaya alur admin tetap bisa diuji.
  if (vars['APP_ENV'] === 'test') return { sendBatch: () => Promise.resolve() };
  return null;
}

/** Index konten tersedia untuk situs ini (antrean ada & modul AI menyala). */
export const indexingAvailable = (site: Site): boolean =>
  indexQueue() !== null && aiModuleEnabled(site);

/**
 * Masukkan konten ke antrean index. `at` = waktu terbit terjadwal (pesan ditunda sampai
 * saat itu). Mengembalikan jumlah pesan yang terkirim.
 */
export async function queueIndex(
  site: Site,
  items: { kind: IndexKind; id: string }[],
  at?: Date,
): Promise<number> {
  const queue = indexQueue();
  if (!queue || !aiModuleEnabled(site) || items.length === 0) return 0;
  const delay = at ? queueDelaySeconds(at, new Date()) : 0;
  const messages = items.map((item) => ({
    body: { siteId: site.id, kind: item.kind, id: item.id },
    ...(delay > 0 ? { delaySeconds: delay } : {}),
  }));
  try {
    for (let i = 0; i < messages.length; i += BATCH) {
      await queue.sendBatch(messages.slice(i, i + BATCH));
    }
    return messages.length;
  } catch (error) {
    console.warn(
      JSON.stringify({
        msg: 'antrean index gagal',
        site: site.id,
        error: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return 0;
  }
}

/** Semua halaman & artikel situs (untuk "Index ulang semua"). */
export async function queueReindexAll(site: Site): Promise<number> {
  const scope = forSite(createDb(env.DB), site.id);
  const [pageRows, postRows] = await Promise.all([
    scope.findMany(pages),
    site.modules['blog'] === true ? scope.findMany(posts) : Promise.resolve([]),
  ]);
  return queueIndex(site, [
    ...pageRows.map((p) => ({ kind: 'page' as const, id: p.id })),
    ...postRows.map((p) => ({ kind: 'post' as const, id: p.id })),
  ]);
}
