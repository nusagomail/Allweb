/**
 * Data yang dibutuhkan komponen blok saat render, disiapkan halaman SEBELUM render
 * (satu kali query per jenis data, bukan per blok).
 */
import type { ContactFormStatus, ImageRef } from './common';

export interface ResolvedMedia {
  url: string;
  width?: number | undefined;
  height?: number | undefined;
  /** Alt bawaan media untuk locale halaman. */
  alt: string;
  /** Tipe MIME, mis. `image/png` (penting untuk Open Graph: SVG tidak didukung). */
  mime?: string | undefined;
  /** Versi lebih kecil untuk `srcset`, mis. `/media/x/480.webp 480w, /media/x/original.jpg 1200w`. */
  srcset?: string | undefined;
  /** Titik fokus (persen, 0–100) untuk gambar yang dipotong `object-fit: cover`. */
  focalX?: number | undefined;
  focalY?: number | undefined;
  /** Waktu unggah (untuk `uploadDate` VideoObject). */
  createdAt?: Date | undefined;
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
  /** Untuk blok `contact_form`; tidak ada = halaman tanpa form kontak. */
  contact?: ContactFormContext | undefined;
  /** Modul `tools` menyala untuk situs ini; bila tidak, blok `tool` tidak ditampilkan. */
  toolsEnabled?: boolean | undefined;
}

export interface ContactFormContext {
  /** Site key Turnstile (publik). `null` = form belum dikonfigurasi. */
  siteKey: string | null;
  /** Path halaman ini (dengan prefix bahasa), dikirim sebagai tujuan kembali. */
  returnTo: string;
  /** Hasil kiriman sebelumnya, khusus form dengan id `formId`. */
  result: { formId: string; status: ContactFormStatus } | null;
}

export interface ResolvedImage {
  src: string;
  alt: string;
  width?: number | undefined;
  height?: number | undefined;
  srcset?: string | undefined;
  /**
   * Kelas titik fokus (`fx-20 fy-70`, kelipatan 10) atau undefined bila di tengah.
   * Lewat kelas, bukan `style=`, karena CSP situs berbasis hash (ADR 0012).
   */
  focalClass?: string | undefined;
}

const step10 = (v: number) => Math.min(100, Math.max(0, Math.round(v / 10) * 10));

/** Kelas CSS titik fokus; undefined bila (dibulatkan) tepat di tengah. */
export function focalClass(x = 50, y = 50): string | undefined {
  const fx = step10(x);
  const fy = step10(y);
  return fx === 50 && fy === 50 ? undefined : `fx-${String(fx)} fy-${String(fy)}`;
}

/** Gambar siap render, atau `undefined` bila media sudah tidak ada (blok tetap tampil). */
export function resolveImage(ref: ImageRef, ctx: BlockContext): ResolvedImage | undefined {
  const media = ctx.media.get(ref.mediaId);
  if (!media) return undefined;
  return {
    src: media.url,
    alt: ref.alt ?? media.alt,
    width: media.width,
    height: media.height,
    srcset: media.srcset,
    focalClass: focalClass(media.focalX, media.focalY),
  };
}
