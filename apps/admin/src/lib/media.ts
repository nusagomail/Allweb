import type { Media } from '@allweb/db';
import { AI_IMAGE_TYPES, MAX_IMAGE_BYTES, type AiImageType } from '@allweb/module-ai';

import { sitePath } from './paths';

/** URL pratinjau file media di admin (route `media/file/[...key]`). */
export const adminMediaUrl = (slug: string, r2Key: string): string =>
  sitePath(slug, `media/file/${r2Key.split('/').map(encodeURIComponent).join('/')}`);

/** Gambar kecil untuk grid: versi WebP terkecil ≥ 400 px, atau file asli. */
export function thumbKey(m: Media): string {
  return (m.variants.find((v) => v.width >= 400) ?? m.variants.at(-1))?.r2Key ?? m.r2Key;
}

/** Gambar sedang untuk halaman detail. */
export function previewKey(m: Media): string {
  return (m.variants.find((v) => v.width >= 900) ?? m.variants.at(-1))?.r2Key ?? m.r2Key;
}

export const MIME_LABELS: Record<string, string> = {
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
  'image/svg+xml': 'SVG',
  'video/mp4': 'Video MP4',
  'video/webm': 'Video WebM',
};

export const isVideo = (m: Pick<Media, 'mime'>): boolean => m.mime.startsWith('video/');

/**
 * Gambar yang dikirim ke AI untuk saran alt (ADR 0029): versi WebP terkecil ≥ 400 px (murah &
 * cukup jelas), atau file asli bila jenisnya didukung dan ukurannya wajar. `null` = tidak bisa.
 */
export function aiImageSource(m: Media): { key: string; mime: AiImageType } | null {
  const variant = m.variants.find((v) => v.width >= 400) ?? m.variants.at(-1);
  if (variant && variant.size <= MAX_IMAGE_BYTES) return { key: variant.r2Key, mime: 'image/webp' };
  const mime = AI_IMAGE_TYPES.find((t) => t === m.mime);
  return mime && m.size <= MAX_IMAGE_BYTES ? { key: m.r2Key, mime } : null;
}
