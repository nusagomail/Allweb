/**
 * Mengenali jenis & ukuran gambar dari byte awalnya (magic bytes), tanpa library.
 * Dipakai server saat unggah media: tipe dari browser/nama file TIDAK dipercaya (ADR 0023).
 */

export type ImageMime =
  'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'image/avif' | 'image/svg+xml';

export interface ImageInfo {
  mime: ImageMime;
  /** Ukuran piksel bila terbaca dari header (SVG/AVIF: tidak selalu). */
  width?: number;
  height?: number;
}

const ascii = (b: Uint8Array, start: number, len: number): string =>
  String.fromCharCode(...b.subarray(start, start + len));

const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | ((b[i + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, i: number) => ((u16be(b, i) << 16) >>> 0) + u16be(b, i + 2);

function sized(mime: ImageMime, width: number, height: number): ImageInfo {
  return width > 0 && height > 0 ? { mime, width, height } : { mime };
}

function jpegSize(b: Uint8Array): ImageInfo {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = b[i + 1] ?? 0;
    // SOF0–SOF15 kecuali DHT (C4), JPG (C8), DAC (CC): berisi tinggi & lebar.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return sized('image/jpeg', u16be(b, i + 7), u16be(b, i + 5));
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    i += 2 + u16be(b, i + 2);
  }
  return { mime: 'image/jpeg' };
}

function webpSize(b: Uint8Array): ImageInfo {
  const chunk = ascii(b, 12, 4);
  if (chunk === 'VP8X') return sized('image/webp', u24le(b, 24) + 1, u24le(b, 27) + 1);
  if (chunk === 'VP8L' && b[20] === 0x2f) {
    const bits = (b[21] ?? 0) | ((b[22] ?? 0) << 8) | ((b[23] ?? 0) << 16) | ((b[24] ?? 0) << 24);
    return sized('image/webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (chunk === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return sized('image/webp', u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
  }
  return { mime: 'image/webp' };
}

function looksLikeSvg(b: Uint8Array): boolean {
  const head = new TextDecoder()
    .decode(b.subarray(0, 1024))
    .replace(/^\uFEFF/, '')
    .trimStart();
  if (!/^<(\?xml|svg|!--|!DOCTYPE svg)/i.test(head)) return false;
  return /<svg[\s>]/i.test(head);
}

/** Jenis & ukuran gambar dari byte awal file (cukup ±64 KB pertama), atau null bila bukan gambar dikenal. */
export function sniffImage(bytes: Uint8Array): ImageInfo | null {
  const b = bytes;
  if (b.length < 12) return looksLikeSvg(b) ? { mime: 'image/svg+xml' } : null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return jpegSize(b);
  if (ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n' && ascii(b, 12, 4) === 'IHDR') {
    return sized('image/png', u32be(b, 16), u32be(b, 20));
  }
  if (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a') {
    return sized('image/gif', u16le(b, 6), u16le(b, 8));
  }
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return webpSize(b);
  if (ascii(b, 4, 4) === 'ftyp' && ['avif', 'avis'].includes(ascii(b, 8, 4))) {
    return { mime: 'image/avif' };
  }
  return looksLikeSvg(b) ? { mime: 'image/svg+xml' } : null;
}

export const IMAGE_EXTENSIONS: Readonly<Record<ImageMime, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

export type VideoMime = 'video/mp4' | 'video/webm';

/** Merek `ftyp` MP4 yang diputar browser (bukan QuickTime `qt  `, HEIC, atau AVIF). */
const MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VH',
  'dash',
  'MSNV',
]);

/** Jenis video dari byte awal (MP4 H.264/HEVC dalam kontainer ISO, atau WebM), atau null. */
export function sniffVideo(bytes: Uint8Array): VideoMime | null {
  const b = bytes;
  if (b.length < 12) return null;
  if (ascii(b, 4, 4) === 'ftyp' && MP4_BRANDS.has(ascii(b, 8, 4))) return 'video/mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    // EBML: DocType "webm" ada di header awal (Matroska biasa ditolak).
    return ascii(b, 0, Math.min(b.length, 64)).includes('webm') ? 'video/webm' : null;
  }
  return null;
}

export const VIDEO_EXTENSIONS: Readonly<Record<VideoMime, string>> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};
