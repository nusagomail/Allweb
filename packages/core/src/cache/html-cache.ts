/**
 * Edge cache HTML (BLUEPRINT §5 langkah 4–5, ADR 0013).
 *
 * Kunci cache = origin + path + `content_version` situs + versi pengaturan situs + ID build. Publish di admin menaikkan
 * `content_version` → kunci baru → cache lama otomatis tidak terpakai. ID build mencegah HTML
 * lama (yang merujuk aset CSS/JS lama) tersaji setelah deploy.
 *
 * Fungsi murni; pemakaian Cache API ada di `apps/web/src/lib/edge-cache.ts`.
 */

/** Prefix path yang TIDAK lewat cache HTML (punya aturan sendiri atau dinamis). */
export const CACHE_BYPASS_PREFIXES = ['/api/', '/og/', '/media/', '/preview/', '/_'] as const;

/**
 * Parameter pelacakan yang tidak memengaruhi isi halaman. Dibuang dari kunci, supaya
 * kunjungan dari tautan iklan/media sosial tetap kena cache.
 */
export const TRACKING_PARAMS: readonly (string | RegExp)[] = [
  /^utm_/,
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'dclid',
  'twclid',
  'ttclid',
  'li_fat_id',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  'ref',
];

const isTracking = (name: string) =>
  TRACKING_PARAMS.some((p) => (typeof p === 'string' ? p === name : p.test(name)));

export type CacheDecision =
  | { kind: 'cache'; key: string }
  /** Tidak di-cache: alasan untuk header `x-cache` & tes. */
  | { kind: 'bypass'; reason: 'method' | 'path' | 'query' | 'auth' };

export interface CacheInput {
  method: string;
  url: URL;
  headers: Headers;
  contentVersion: number;
  /** `updatedAt` situs (epoch ms) dari tenant resolver; berubah saat pengaturan disimpan. */
  siteVersion: number;
  buildId: string;
}

export function decideHtmlCache(input: CacheInput): CacheDecision {
  const { url } = input;
  // Cache API hanya mencocokkan GET.
  if (input.method !== 'GET') return { kind: 'bypass', reason: 'method' };
  if (CACHE_BYPASS_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    return { kind: 'bypass', reason: 'path' };
  }
  if (input.headers.has('authorization')) return { kind: 'bypass', reason: 'auth' };
  // Parameter lain (mis. `?contact=sent` hasil form) mengubah isi halaman → jangan di-cache.
  for (const name of url.searchParams.keys()) {
    if (!isTracking(name)) return { kind: 'bypass', reason: 'query' };
  }
  const key = new URL(url.pathname, url.origin);
  key.searchParams.set('__cv', String(input.contentVersion));
  key.searchParams.set('__s', String(input.siteVersion));
  key.searchParams.set('__b', input.buildId);
  return { kind: 'cache', key: key.href };
}

/** Batas umur salinan di edge (detik). Kunci berganti saat publish, jadi boleh panjang. */
export const EDGE_TTL_MAX = 24 * 60 * 60;
/** Minimal supaya konten terjadwal yang sudah dekat tidak membuat cache tak berguna. */
export const EDGE_TTL_MIN = 30;

/**
 * Umur salinan cache: tidak melewati waktu terbit konten terjadwal berikutnya, supaya
 * artikel/halaman terjadwal muncul tepat waktu tanpa perlu publish ulang.
 */
export function edgeTtl(now: Date, nextScheduledAt: Date | null): number {
  if (!nextScheduledAt) return EDGE_TTL_MAX;
  const seconds = Math.floor((nextScheduledAt.getTime() - now.getTime()) / 1000);
  return Math.min(EDGE_TTL_MAX, Math.max(EDGE_TTL_MIN, seconds));
}

/** Hanya respons sukses tanpa cookie dan tanpa `no-store` yang boleh disimpan. */
export function isStorable(response: Response): boolean {
  if (response.status !== 200) return false;
  if (response.headers.has('set-cookie')) return false;
  const cc = response.headers.get('cache-control') ?? '';
  return !/\b(no-store|private)\b/i.test(cc);
}

/** Header untuk browser pada halaman HTML: selalu cek ulang (konten bisa dipublish kapan saja). */
export const BROWSER_HTML_CACHE_CONTROL = 'public, max-age=0, must-revalidate';
