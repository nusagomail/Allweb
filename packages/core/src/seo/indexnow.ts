/**
 * IndexNow (BLUEPRINT §9): memberi tahu Bing, Yandex, dll. saat URL baru/berubah.
 * Dipanggil oleh alur publish di admin (tugas 13–14). Kunci per situs dilayani di `/<kunci>.txt`.
 */
import { z } from 'zod';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

/** Kunci IndexNow situs: id situs tanpa tanda hubung (32 hex, publik menurut desain IndexNow). */
export const indexNowKey = (siteId: string): string => siteId.replace(/-/g, '').toLowerCase();

const urlListSchema = z
  .array(z.url({ protocol: /^https$/ }))
  .min(1)
  .max(10_000);

export interface IndexNowInput {
  /** Hostname kanonik situs, mis. `contoh.id`. */
  host: string;
  siteId: string;
  urls: readonly string[];
  fetch?: typeof fetch;
}

/** `true` bila diterima (200/202). Tidak pernah melempar: kegagalan hanya dicatat pemanggil. */
export async function submitIndexNow(input: IndexNowInput): Promise<boolean> {
  const urls = urlListSchema.safeParse(
    input.urls.filter((u) => {
      try {
        return new URL(u).hostname === input.host;
      } catch {
        return false;
      }
    }),
  );
  if (!urls.success) return false;
  const key = indexNowKey(input.siteId);
  try {
    const res = await (input.fetch ?? fetch)(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: input.host,
        key,
        keyLocation: `https://${input.host}/${key}.txt`,
        urlList: urls.data,
      }),
    });
    return res.status === 200 || res.status === 202;
  } catch {
    return false;
  }
}
