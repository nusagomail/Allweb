/**
 * Data yang dibutuhkan komponen blok saat render, disiapkan halaman SEBELUM render
 * (satu kali query per jenis data, bukan per blok).
 */
import type { ImageRef } from './common';

export interface ResolvedMedia {
  url: string;
  width?: number | undefined;
  height?: number | undefined;
  /** Alt bawaan media untuk locale halaman. */
  alt: string;
}

export interface PostSummary {
  title: string;
  href: string;
  excerpt?: string | undefined;
  publishedAt?: string | undefined;
}

export interface BlockContext {
  media: ReadonlyMap<string, ResolvedMedia>;
  /** Hasil kueri untuk tiap blok `post_list`, dikunci dengan id blok. */
  posts: ReadonlyMap<string, readonly PostSummary[]>;
}

export interface ResolvedImage {
  src: string;
  alt: string;
  width?: number | undefined;
  height?: number | undefined;
}

/** Gambar siap render, atau `undefined` bila media sudah tidak ada (blok tetap tampil). */
export function resolveImage(ref: ImageRef, ctx: BlockContext): ResolvedImage | undefined {
  const media = ctx.media.get(ref.mediaId);
  if (!media) return undefined;
  return { src: media.url, alt: ref.alt ?? media.alt, width: media.width, height: media.height };
}
