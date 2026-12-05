/**
 * Menyajikan objek media dari R2 dengan dukungan `Range` (wajib untuk memutar & menggeser
 * video; ADR 0024). Dipakai route publik `/media/...` dan pratinjau admin.
 */
import { SERVABLE_MEDIA_TYPES } from './media';

export interface ByteRange {
  offset: number;
  length: number;
}

/**
 * `Range: bytes=…` → potongan, `null` = kirim utuh (tanpa header, rusak, atau multi-range),
 * `'unsatisfiable'` = di luar ukuran file (416).
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | null | 'unsatisfiable' {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, startRaw = '', endRaw = ''] = m;
  if (startRaw === '' && endRaw === '') return null;
  if (startRaw === '') {
    const suffix = Number(endRaw);
    if (suffix === 0) return 'unsatisfiable';
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const start = Number(startRaw);
  if (start >= size) return 'unsatisfiable';
  const end = endRaw === '' ? size - 1 : Math.min(Number(endRaw), size - 1);
  if (end < start) return null;
  return { offset: start, length: end - start + 1 };
}

interface StoredObject {
  size: number;
  httpEtag: string;
  httpMetadata?: { contentType?: string } | undefined;
}

/** Bagian minimal R2 yang dibutuhkan; `R2Bucket` memenuhinya. */
export interface MediaReader {
  head(key: string): Promise<StoredObject | null>;
  get(
    key: string,
    options?: { range?: { offset: number; length: number } },
  ): Promise<(StoredObject & { body: ReadableStream }) | null>;
}

const isServable = (type: string) => (SERVABLE_MEDIA_TYPES as readonly string[]).includes(type);

/**
 * Respons file media (200 utuh / 206 potongan / 416) atau `null` bila tidak ada atau
 * tipenya tidak boleh disajikan. Header keamanan sama untuk semua tipe.
 */
export async function serveMediaObject(
  bucket: MediaReader,
  key: string,
  rangeHeader: string | null,
  cacheControl: string,
): Promise<Response | null> {
  const meta = await bucket.head(key);
  if (!meta) return null;
  const type = meta.httpMetadata?.contentType ?? '';
  if (!isServable(type)) return null;

  const headers = new Headers({
    'content-type': type,
    etag: meta.httpEtag,
    'cache-control': cacheControl,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    // SVG dibuka langsung tidak boleh menjalankan skrip di origin situs.
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  });

  const range = parseRange(rangeHeader, meta.size);
  if (range === 'unsatisfiable') {
    headers.set('content-range', `bytes */${String(meta.size)}`);
    return new Response(null, { status: 416, headers });
  }
  const object = await bucket.get(key, range ? { range } : undefined);
  if (!object) return null;
  if (range) {
    headers.set(
      'content-range',
      `bytes ${String(range.offset)}-${String(range.offset + range.length - 1)}/${String(meta.size)}`,
    );
    headers.set('content-length', String(range.length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set('content-length', String(meta.size));
  return new Response(object.body, { headers });
}
