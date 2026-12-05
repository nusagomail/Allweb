/**
 * Media publik disajikan Worker dari R2 di `/media/<r2Key>` (ADR 0008).
 * Kunci R2 selalu diawali `<siteId>/`, sehingga route bisa memastikan sebuah file milik
 * situs yang sedang diakses tanpa query database.
 */
import type { ResolvedMedia } from '@allweb/blocks';
import { media, type Locale, type SiteScope } from '@allweb/db';
import { inArray } from 'drizzle-orm';

export const MEDIA_PATH_PREFIX = '/media/';

/** Tipe file yang boleh disajikan dari bucket media. */
export const SERVABLE_MEDIA_TYPES = [
  'image/avif',
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/svg+xml',
  'video/mp4',
  'video/webm',
] as const;

export const mediaUrl = (r2Key: string) => `${MEDIA_PATH_PREFIX}${r2Key}`;

/**
 * Validasi kunci dari URL `/media/...` untuk situs ini. Mengembalikan kunci R2 atau null.
 * Menolak traversal, karakter aneh, dan file milik situs lain.
 */
export function mediaKeyForSite(rawKey: string, siteId: string): string | null {
  if (rawKey.length > 512) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(rawKey)) return null;
  if (rawKey.split('/').some((part) => part === '' || part === '.' || part === '..')) return null;
  return rawKey.startsWith(`${siteId}/`) ? rawKey : null;
}

/**
 * `srcset` dari versi WebP kecil + file asli sebagai ukuran terbesar (ADR 0023).
 * Tanpa versi atau tanpa lebar asli (SVG) → undefined: cukup `src`.
 */
export function mediaSrcset(row: {
  r2Key: string;
  width: number | null;
  variants: readonly { width: number; r2Key: string }[];
}): string | undefined {
  if (row.variants.length === 0 || !row.width) return undefined;
  const parts = [...row.variants]
    .filter((v) => v.width < (row.width ?? 0))
    .sort((x, y) => x.width - y.width)
    .map((v) => `${mediaUrl(v.r2Key)} ${String(v.width)}w`);
  if (parts.length === 0) return undefined;
  return [...parts, `${mediaUrl(row.r2Key)} ${String(row.width)}w`].join(', ');
}

/** Muat media (satu query) → peta id → data siap render untuk bahasa ini. */
export async function loadMedia(
  scope: SiteScope,
  ids: readonly string[],
  locale: Locale,
): Promise<Map<string, ResolvedMedia>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await scope.findMany(media, inArray(media.id, unique));
  return new Map(
    rows.map((row) => [
      row.id,
      {
        url: mediaUrl(row.r2Key),
        width: row.width ?? undefined,
        height: row.height ?? undefined,
        alt: row.alt[locale] ?? '',
        mime: row.mime,
        srcset: mediaSrcset(row),
        focalX: row.focalX,
        focalY: row.focalY,
        createdAt: row.createdAt,
      },
    ]),
  );
}
