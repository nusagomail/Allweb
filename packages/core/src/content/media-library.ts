/**
 * Media library admin (Fase 2 tugas 1, ADR 0023): unggah ke R2, daftar + cari + folder,
 * ubah nama/alt/fokus, hapus aman (ditolak bila masih dipakai).
 *
 * - Browser admin membuat versi WebP (lebar 480/960/1600) sebelum unggah; server hanya
 *   memvalidasi (magic bytes + ukuran) lalu menyimpan. Tidak ada layanan berbayar.
 * - Kunci R2: `<siteId>/m/<mediaId>/original.<ext>` dan `<siteId>/m/<mediaId>/<lebar>.webp`,
 *   jadi route publik `/media/...` tetap bisa memastikan pemilik file (ADR 0008).
 * - Semua query lewat `SiteScope` (`forSite`).
 */
import {
  authors,
  media,
  mediaFolderSchema,
  mediaUpdateSchema,
  newId,
  pageDrafts,
  pageTranslations,
  posts,
  productMedia,
  type LocalizedText,
  type Media,
  type MediaVariant,
  type SiteScope,
} from '@allweb/db';
import { and, desc, eq, or, sql, type SQL } from 'drizzle-orm';

import { failure, zodIssues, type ValidationResult } from './editing';
import {
  IMAGE_EXTENSIONS,
  sniffImage,
  sniffVideo,
  VIDEO_EXTENSIONS,
  type ImageMime,
} from './image-info';

export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;
export const MAX_VARIANT_BYTES = 5 * 1024 * 1024;
/** Lebar versi WebP yang dibuat browser admin (lebih kecil dari asli saja). */
export const MEDIA_VARIANT_WIDTHS = [480, 960, 1600] as const;
export const MEDIA_PAGE_SIZE = 48;
/**
 * Video kecil disimpan di R2 (BLUEPRINT §13). Batas di bawah batas body request Workers
 * (100 MB); video lebih besar → Cloudflare Stream (berbayar, butuh persetujuan pemilik).
 */
export const MAX_VIDEO_BYTES = 90 * 1024 * 1024;
/** Batas wajar dimensi gambar asli (piksel). */
const MAX_DIMENSION = 20_000;
/** Gambar yang dibuatkan versi WebP (SVG tetap vektor; GIF agar animasi tidak hilang). */
const RESIZABLE: readonly ImageMime[] = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

/** Penyimpanan objek minimal; `R2Bucket` memenuhinya. */
export interface MediaStore {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

/**
 * Penyimpanan untuk unggahan video: isi dialirkan (tidak ditahan di memori). Pemanggil di
 * Worker membungkus stream dengan `FixedLengthStream(size)` karena R2 butuh panjang pasti.
 */
export interface VideoStore {
  put(
    key: string,
    value: ReadableStream<Uint8Array>,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface VideoUploadInput {
  name: string;
  /** Ukuran dari header `Content-Length` (wajib ada). */
  size: number;
  body: ReadableStream<Uint8Array>;
  folder?: string | undefined;
  /** Ukuran video dari browser (`videoWidth`/`videoHeight`). */
  width?: number | undefined;
  height?: number | undefined;
}

export interface UploadFile {
  name: string;
  bytes: Uint8Array;
}

export interface MediaUploadInput {
  original: UploadFile;
  variants: readonly UploadFile[];
  folder?: string | undefined;
  /** Ukuran dari browser; dipakai hanya bila header file tidak memuatnya (SVG/AVIF). */
  width?: number | undefined;
  height?: number | undefined;
}

const MB = (n: number) => `${String(Math.round(n / 1024 / 1024))} MB`;

/** Nama tampilan dari nama file: tanpa path, satu baris, maks 200 karakter. */
export function mediaNameFromFile(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  const clean = Array.from(base)
    .filter((c) => {
      const n = c.codePointAt(0) ?? 0;
      return n > 0x1f && n !== 0x7f; // buang karakter kontrol
    })
    .join('')
    .trim();
  return clean.slice(0, 200) || 'gambar';
}

const dimension = (n: number | undefined): number | null =>
  n !== undefined && Number.isInteger(n) && n > 0 && n <= MAX_DIMENSION ? n : null;

const keyFor = (siteId: string, id: string, file: string) => `${siteId}/m/${id}/${file}`;

/** Validasi + simpan unggahan. File gagal validasi tidak pernah menyentuh R2. */
export async function uploadMedia(
  scope: SiteScope,
  store: MediaStore,
  input: MediaUploadInput,
): Promise<ValidationResult<Media>> {
  const { original } = input;
  if (original.bytes.byteLength === 0) return failure('File kosong', 'file');
  if (original.bytes.byteLength > MAX_ORIGINAL_BYTES) {
    return failure(`File terlalu besar (maks ${MB(MAX_ORIGINAL_BYTES)})`, 'file');
  }
  const info = sniffImage(original.bytes.subarray(0, 64 * 1024));
  if (!info)
    return failure('Format tidak didukung. Pakai JPG, PNG, WebP, AVIF, GIF, atau SVG.', 'file');

  const folder = mediaFolderSchema.safeParse(input.folder ?? '');
  if (!folder.success) return { ok: false, issues: zodIssues(folder.error, 'folder') };

  const width = info.width ?? dimension(input.width);
  const height = info.height ?? dimension(input.height);
  if (
    info.width !== undefined &&
    (info.width > MAX_DIMENSION || (info.height ?? 0) > MAX_DIMENSION)
  ) {
    return failure('Dimensi gambar terlalu besar', 'file');
  }

  // Versi WebP: hanya untuk foto/raster, tiap lebar unik, tidak lebih besar dari asli, rasio sama.
  if (input.variants.length > 0 && !RESIZABLE.includes(info.mime)) {
    return failure('Versi ukuran hanya untuk JPG, PNG, WebP, atau AVIF', 'variants');
  }
  if (input.variants.length > MEDIA_VARIANT_WIDTHS.length) {
    return failure('Terlalu banyak versi ukuran', 'variants');
  }
  const variants: (MediaVariant & { bytes: Uint8Array })[] = [];
  const id = newId();
  for (const v of input.variants) {
    if (v.bytes.byteLength === 0 || v.bytes.byteLength > MAX_VARIANT_BYTES) {
      return failure('Ukuran versi gambar tidak wajar', 'variants');
    }
    const vi = sniffImage(v.bytes.subarray(0, 64));
    if (vi?.mime !== 'image/webp' || !vi.width || !vi.height) {
      return failure('Versi ukuran harus WebP', 'variants');
    }
    if (variants.some((x) => x.width === vi.width)) {
      return failure('Lebar versi ukuran ganda', 'variants');
    }
    if (width && height) {
      if (vi.width > width) return failure('Versi ukuran lebih besar dari asli', 'variants');
      const expected = (vi.width * height) / width;
      if (Math.abs(vi.height - expected) > Math.max(2, expected * 0.02)) {
        return failure('Rasio versi ukuran tidak sama dengan asli', 'variants');
      }
    }
    variants.push({
      width: vi.width,
      height: vi.height,
      size: v.bytes.byteLength,
      r2Key: keyFor(scope.siteId, id, `${String(vi.width)}.webp`),
      bytes: v.bytes,
    });
  }
  variants.sort((a, b) => a.width - b.width);

  const r2Key = keyFor(scope.siteId, id, `original.${IMAGE_EXTENSIONS[info.mime]}`);
  const written: string[] = [];
  try {
    await store.put(r2Key, original.bytes, { httpMetadata: { contentType: info.mime } });
    written.push(r2Key);
    for (const v of variants) {
      await store.put(v.r2Key, v.bytes, { httpMetadata: { contentType: 'image/webp' } });
      written.push(v.r2Key);
    }
    const [row] = await scope.insert(media, {
      id,
      r2Key,
      mime: info.mime,
      size: original.bytes.byteLength,
      width,
      height,
      name: mediaNameFromFile(original.name),
      folder: folder.data,
      variants: variants.map((v) => ({
        width: v.width,
        height: v.height,
        r2Key: v.r2Key,
        size: v.size,
      })),
    });
    if (!row) throw new Error('insert media gagal');
    return { ok: true, value: row };
  } catch (err) {
    if (written.length > 0) await store.delete(written);
    throw err;
  }
}

/**
 * Baca `n` byte pertama sebuah stream tanpa kehilangan isinya: hasilnya byte awal + stream
 * baru yang mengalirkan ulang byte awal itu lalu sisanya.
 */
export async function peekStream(
  stream: ReadableStream<Uint8Array>,
  n: number,
): Promise<{ head: Uint8Array; stream: ReadableStream<Uint8Array> }> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let done = false;
  while (total < n && !done) {
    const r = await reader.read();
    if (r.done) done = true;
    else {
      chunks.push(r.value);
      total += r.value.byteLength;
    }
  }
  const head = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    head.set(c, at);
    at += c.byteLength;
  }
  let replayed = false;
  const replay = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!replayed) {
        replayed = true;
        if (head.byteLength > 0) controller.enqueue(head);
        if (done) controller.close();
        return;
      }
      const r = await reader.read();
      if (r.done) controller.close();
      else controller.enqueue(r.value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return { head: head.subarray(0, Math.min(n, head.byteLength)), stream: replay };
}

/**
 * Unggah video MP4/WebM (ADR 0024). Byte awal diperiksa SEBELUM menulis ke R2; isi lalu
 * dialirkan langsung ke kunci akhir. Gagal simpan ke database → objek R2 dihapus lagi.
 */
export async function uploadVideo(
  scope: SiteScope,
  store: VideoStore,
  input: VideoUploadInput,
): Promise<ValidationResult<Media>> {
  if (!Number.isInteger(input.size) || input.size <= 0) return failure('File kosong', 'file');
  if (input.size > MAX_VIDEO_BYTES) {
    return failure(
      `Video terlalu besar (maks ${MB(MAX_VIDEO_BYTES)}). Perkecil dulu atau pakai YouTube/Vimeo.`,
      'file',
    );
  }
  const folder = mediaFolderSchema.safeParse(input.folder ?? '');
  if (!folder.success) return { ok: false, issues: zodIssues(folder.error, 'folder') };

  const { head, stream } = await peekStream(input.body, 64);
  const mime = sniffVideo(head);
  if (!mime) {
    await stream.cancel();
    return failure('Format video tidak didukung. Pakai MP4 (H.264) atau WebM.', 'file');
  }

  const id = newId();
  const r2Key = keyFor(scope.siteId, id, `original.${VIDEO_EXTENSIONS[mime]}`);
  await store.put(r2Key, stream, { httpMetadata: { contentType: mime } });
  try {
    const [row] = await scope.insert(media, {
      id,
      r2Key,
      mime,
      size: input.size,
      width: dimension(input.width),
      height: dimension(input.height),
      name: mediaNameFromFile(input.name),
      folder: folder.data,
      variants: [],
    });
    if (!row) throw new Error('insert media gagal');
    return { ok: true, value: row };
  } catch (err) {
    await store.delete(r2Key);
    throw err;
  }
}

export interface MediaListFilter {
  /** Cari di nama & alt (semua bahasa). */
  q?: string | undefined;
  /** `undefined` = semua folder; `''` = akar saja. */
  folder?: string | undefined;
  page?: number | undefined;
}

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function listMediaLibrary(
  scope: SiteScope,
  filter: MediaListFilter = {},
): Promise<{ items: Media[]; total: number; page: number; pages: number }> {
  const conds: SQL[] = [];
  const q = filter.q?.trim().slice(0, 100);
  if (q) {
    const p = likePattern(q.toLowerCase());
    const match = or(
      sql`lower(${media.name}) LIKE ${p} ESCAPE '\\'`,
      sql`lower(${media.alt}) LIKE ${p} ESCAPE '\\'`,
    );
    if (match) conds.push(match);
  }
  if (filter.folder !== undefined) conds.push(eq(media.folder, filter.folder));
  const where = conds.length > 0 ? and(...conds) : undefined;

  const total = await scope.count(media, where);
  const pages = Math.max(1, Math.ceil(total / MEDIA_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(filter.page ?? 1)), pages);
  const items = await scope.findMany(media, where, {
    orderBy: [desc(media.createdAt), desc(media.id)],
    limit: MEDIA_PAGE_SIZE,
    offset: (page - 1) * MEDIA_PAGE_SIZE,
  });
  return { items, total, page, pages };
}

/** Semua folder yang dipakai situs ini, urut abjad (akar `''` tidak termasuk). */
export async function listMediaFolders(scope: SiteScope): Promise<string[]> {
  const rows = await scope.findMany(media);
  return [...new Set(rows.map((r) => r.folder).filter(Boolean))].sort();
}

export async function getMedia(scope: SiteScope, id: string): Promise<Media | null> {
  return scope.findFirst(media, eq(media.id, id));
}

/** Ubah nama, folder, alt per bahasa (kosong = dihapus), dan titik fokus. */
export async function updateMedia(
  scope: SiteScope,
  id: string,
  input: unknown,
): Promise<ValidationResult<Media>> {
  const parsed = mediaUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const current = await getMedia(scope, id);
  if (!current) return failure('Media tidak ditemukan');
  const alt: LocalizedText = Object.fromEntries(
    Object.entries(parsed.data.alt).filter(([, v]) => v !== ''),
  );
  const [row] = await scope.update(
    media,
    {
      name: parsed.data.name,
      folder: parsed.data.folder,
      alt,
      focalX: parsed.data.focalX,
      focalY: parsed.data.focalY,
    },
    eq(media.id, id),
  );
  return row ? { ok: true, value: row } : failure('Media tidak ditemukan');
}

/** Tempat media dipakai (kosong = aman dihapus). `settings` = pengaturan situs (logo). */
export async function mediaUsage(
  scope: SiteScope,
  id: string,
  settings: Record<string, unknown> = {},
): Promise<string[]> {
  const quoted = `%"${id.replace(/[\\%_"]/g, '')}"%`;
  const inJson = (col: unknown) => sql`${col} LIKE ${quoted}`;
  const [og, blocks, drafts, covers, avatars, productImages] = await Promise.all([
    scope.count(pageTranslations, eq(pageTranslations.ogImageId, id)),
    scope.count(pageTranslations, inJson(pageTranslations.blocks)),
    scope.count(pageDrafts, inJson(pageDrafts.blocks)),
    scope.count(posts, eq(posts.coverMediaId, id)),
    scope.count(authors, eq(authors.avatarMediaId, id)),
    scope.count(productMedia, eq(productMedia.mediaId, id)),
  ]);
  const out: string[] = [];
  if (blocks > 0) out.push(`Blok halaman terbit (${String(blocks)})`);
  if (drafts > 0) out.push(`Draf halaman (${String(drafts)})`);
  if (og > 0) out.push(`Gambar berbagi (OG) halaman (${String(og)})`);
  if (covers > 0) out.push(`Sampul artikel (${String(covers)})`);
  if (avatars > 0) out.push(`Foto penulis (${String(avatars)})`);
  if (productImages > 0) out.push(`Foto produk (${String(productImages)})`);
  if (JSON.stringify(settings).includes(`"${id}"`)) out.push('Pengaturan situs (logo)');
  return out;
}

export type DeleteMediaResult = { ok: true; media: Media } | { ok: false; usage: string[] };

/** Hapus media + semua filenya di R2; ditolak bila masih dipakai. */
export async function deleteMedia(
  scope: SiteScope,
  store: MediaStore,
  id: string,
  settings: Record<string, unknown> = {},
): Promise<DeleteMediaResult | null> {
  const current = await getMedia(scope, id);
  if (!current) return null;
  const usage = await mediaUsage(scope, id, settings);
  if (usage.length > 0) return { ok: false, usage };
  await scope.delete(media, eq(media.id, id));
  await store.delete([current.r2Key, ...current.variants.map((v) => v.r2Key)]);
  return { ok: true, media: current };
}
