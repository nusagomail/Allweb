import { createSite, forSite, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MAX_VIDEO_BYTES,
  parseRange,
  peekStream,
  serveMediaObject,
  sniffVideo,
  uploadVideo,
  type MediaReader,
  type VideoStore,
} from '../src';

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const mp4 = (brand = 'isom', size = 2000) => {
  const b = new Uint8Array(size);
  b.set([0, 0, 0, 0x20, ...ascii('ftyp'), ...ascii(brand)]);
  return b;
};
const webm = () => {
  const b = new Uint8Array(200);
  b.set([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84, ...ascii('webm')]);
  return b;
};

/** Stream yang memecah data menjadi potongan kecil (seperti jaringan). */
const chunked = (bytes: Uint8Array, size = 7) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
      c.close();
    },
  });

const readAll = async (s: ReadableStream<Uint8Array>) =>
  new Uint8Array(await new Response(s).arrayBuffer());

function memoryStore() {
  const files = new Map<string, { type?: string | undefined; bytes: Uint8Array }>();
  const store: VideoStore = {
    async put(key, value, options) {
      files.set(key, { type: options?.httpMetadata?.contentType, bytes: await readAll(value) });
    },
    delete(keys) {
      for (const k of [keys].flat()) files.delete(k);
      return Promise.resolve();
    },
  };
  return { store, files };
}

describe('sniffVideo', () => {
  it('MP4 (merek umum) & WebM dikenali', () => {
    expect(sniffVideo(mp4('isom'))).toBe('video/mp4');
    expect(sniffVideo(mp4('mp42'))).toBe('video/mp4');
    expect(sniffVideo(webm())).toBe('video/webm');
  });
  it('QuickTime, AVIF/HEIC, Matroska biasa, dan teks ditolak', () => {
    expect(sniffVideo(mp4('qt  '))).toBeNull();
    expect(sniffVideo(mp4('avif'))).toBeNull();
    expect(sniffVideo(mp4('heic'))).toBeNull();
    const mkv = webm();
    mkv.set(ascii('xxxx'), 12);
    expect(sniffVideo(mkv)).toBeNull();
    expect(sniffVideo(new TextEncoder().encode('<html><script>x</script></html>'))).toBeNull();
  });
});

describe('peekStream', () => {
  it('byte awal terbaca, stream baru tetap berisi data utuh', async () => {
    const data = mp4('isom', 100).map((v, i) => (i > 20 ? i : v));
    const { head, stream } = await peekStream(chunked(data), 16);
    expect(head).toEqual(data.subarray(0, 16));
    expect(await readAll(stream)).toEqual(data);
  });
  it('stream lebih pendek dari n', async () => {
    const { head, stream } = await peekStream(chunked(new Uint8Array([1, 2, 3])), 64);
    expect(Array.from(head)).toEqual([1, 2, 3]);
    expect(Array.from(await readAll(stream))).toEqual([1, 2, 3]);
  });
});

describe('uploadVideo', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let a: SiteScope;
  beforeEach(async () => {
    t = await createTestDb();
    a = forSite(
      t.db,
      (await createSite(t.db, { slug: 'situs-a', name: 'A', status: 'active' })).id,
    );
  });
  afterEach(async () => {
    await t.dispose();
  });

  it('MP4 tersimpan utuh di kunci milik situs, dengan tipe & ukuran', async () => {
    const { store, files } = memoryStore();
    const bytes = mp4('isom', 3000);
    const r = await uploadVideo(a, store, {
      name: 'C:\\video\\Tur Kamar.mp4',
      size: bytes.length,
      body: chunked(bytes, 500),
      folder: 'video',
      width: 1280,
      height: 720,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.value).toMatchObject({
      mime: 'video/mp4',
      size: 3000,
      width: 1280,
      height: 720,
      name: 'Tur Kamar.mp4',
      folder: 'video',
      variants: [],
    });
    expect(r.value.r2Key).toBe(`${a.siteId}/m/${r.value.id}/original.mp4`);
    expect(files.get(r.value.r2Key)).toEqual({ type: 'video/mp4', bytes });
  });

  it('bukan video / terlalu besar / folder salah → ditolak tanpa menulis ke R2', async () => {
    const { store, files } = memoryStore();
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    for (const input of [
      { name: 'jahat.mp4', size: html.length, body: chunked(html) },
      { name: 'besar.mp4', size: MAX_VIDEO_BYTES + 1, body: chunked(mp4()) },
      { name: 'kosong.mp4', size: 0, body: chunked(new Uint8Array()) },
      { name: 'x.mp4', size: 2000, body: chunked(mp4()), folder: '../rahasia' },
    ]) {
      const r = await uploadVideo(a, store, input);
      expect(r.ok, input.name).toBe(false);
    }
    expect(files.size).toBe(0);
  });
});

describe('Range & penyajian media', () => {
  it('parseRange: awal-akhir, terbuka, akhiran, di luar ukuran, rusak', () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange('bytes=0-9', 100)).toEqual({ offset: 0, length: 10 });
    expect(parseRange('bytes=90-', 100)).toEqual({ offset: 90, length: 10 });
    expect(parseRange('bytes=95-500', 100)).toEqual({ offset: 95, length: 5 });
    expect(parseRange('bytes=-20', 100)).toEqual({ offset: 80, length: 20 });
    expect(parseRange('bytes=-500', 100)).toEqual({ offset: 0, length: 100 });
    expect(parseRange('bytes=100-', 100)).toBe('unsatisfiable');
    expect(parseRange('bytes=0-1,5-6', 100)).toBeNull();
    expect(parseRange('items=0-1', 100)).toBeNull();
    expect(parseRange('bytes=9-2', 100)).toBeNull();
  });

  const bucket = (type: string, data: Uint8Array): MediaReader => ({
    head: (key) =>
      Promise.resolve(
        key === 'k'
          ? { size: data.length, httpEtag: '"e"', httpMetadata: { contentType: type } }
          : null,
      ),
    get: (key, options) => {
      if (key !== 'k') return Promise.resolve(null);
      const part = options?.range
        ? data.slice(options.range.offset, options.range.offset + options.range.length)
        : data;
      return Promise.resolve({
        size: data.length,
        httpEtag: '"e"',
        httpMetadata: { contentType: type },
        body: new Response(part).body ?? new ReadableStream(),
      });
    },
  });

  it('200 utuh, 206 potongan, 416 di luar ukuran; tipe asing/tidak ada → null', async () => {
    const data = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
    const b = bucket('video/mp4', data);
    const full = await serveMediaObject(b, 'k', null, 'public');
    expect(full?.status).toBe(200);
    expect(full?.headers.get('accept-ranges')).toBe('bytes');
    expect(full?.headers.get('content-length')).toBe('100');
    expect(full?.headers.get('x-content-type-options')).toBe('nosniff');

    const part = await serveMediaObject(b, 'k', 'bytes=10-19', 'public');
    expect(part?.status).toBe(206);
    expect(part?.headers.get('content-range')).toBe('bytes 10-19/100');
    expect(Array.from(new Uint8Array(await (part ?? new Response()).arrayBuffer()))).toEqual(
      Array.from(data.slice(10, 20)),
    );

    const bad = await serveMediaObject(b, 'k', 'bytes=200-', 'public');
    expect(bad?.status).toBe(416);
    expect(bad?.headers.get('content-range')).toBe('bytes */100');

    expect(await serveMediaObject(b, 'lain', null, 'public')).toBeNull();
    expect(await serveMediaObject(bucket('text/html', data), 'k', null, 'public')).toBeNull();
  });
});
