import { describe, expect, it } from 'vitest';

import { sniffImage } from '../src/content/image-info';

const bytes = (...parts: (number[] | string)[]): Uint8Array =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === 'string' ? Array.from(p, (c) => c.charCodeAt(0)) : p)),
  );
const pad = (b: Uint8Array, n = 64) => {
  const out = new Uint8Array(Math.max(n, b.length));
  out.set(b);
  return out;
};

describe('sniffImage', () => {
  it('PNG: tipe & ukuran dari IHDR', () => {
    const png = bytes('\x89PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', [0, 0, 2, 128, 0, 0, 1, 224]);
    expect(sniffImage(pad(png))).toEqual({ mime: 'image/png', width: 640, height: 480 });
  });

  it('GIF: ukuran little-endian', () => {
    expect(sniffImage(pad(bytes('GIF89a', [0x40, 0x01, 0xf0, 0x00])))).toEqual({
      mime: 'image/gif',
      width: 320,
      height: 240,
    });
  });

  it('JPEG: ukuran dari segmen SOF setelah APP0', () => {
    const jpg = bytes(
      [0xff, 0xd8],
      [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00], // APP0 panjang 4
      [0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20], // SOF0: h=600 w=800
    );
    expect(sniffImage(pad(jpg))).toEqual({ mime: 'image/jpeg', width: 800, height: 600 });
  });

  it('WebP lossy (VP8), lossless (VP8L), dan extended (VP8X)', () => {
    const lossy = bytes(
      'RIFF',
      [0, 0, 0, 0],
      'WEBP',
      'VP8 ',
      [0, 0, 0, 0],
      [0, 0, 0],
      [0x9d, 0x01, 0x2a],
      [0xe0, 0x01, 0x40, 0x01], // 480 x 320
    );
    expect(sniffImage(pad(lossy))).toEqual({ mime: 'image/webp', width: 480, height: 320 });

    const w = 960 - 1;
    const h = 540 - 1;
    const bits = (w & 0x3fff) | ((h & 0x3fff) << 14);
    const lossless = bytes(
      'RIFF',
      [0, 0, 0, 0],
      'WEBP',
      'VP8L',
      [0, 0, 0, 0],
      [0x2f],
      [bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >>> 24) & 0xff],
    );
    expect(sniffImage(pad(lossless))).toEqual({ mime: 'image/webp', width: 960, height: 540 });

    const ext = bytes(
      'RIFF',
      [0, 0, 0, 0],
      'WEBP',
      'VP8X',
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0x3f, 0x06, 0x00, 0x83, 0x04, 0x00],
    ); // 1600 x 1156
    expect(sniffImage(pad(ext))).toEqual({ mime: 'image/webp', width: 1600, height: 1156 });
  });

  it('AVIF dikenali dari ftyp', () => {
    expect(sniffImage(pad(bytes([0, 0, 0, 0x1c], 'ftypavif')))).toEqual({ mime: 'image/avif' });
  });

  it('SVG dikenali dari teks; HTML atau skrip yang menyamar ditolak', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(
      sniffImage(enc('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toEqual({
      mime: 'image/svg+xml',
    });
    expect(sniffImage(enc('﻿  <svg viewBox="0 0 1 1"></svg>'))?.mime).toBe('image/svg+xml');
    expect(sniffImage(enc('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(sniffImage(enc('%PDF-1.7 ...............'))).toBeNull();
    expect(sniffImage(enc('MZ\x90\x00 executable.....'))).toBeNull();
  });
});
