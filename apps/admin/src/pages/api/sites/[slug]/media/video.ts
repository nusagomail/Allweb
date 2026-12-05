/**
 * Unggah satu video (ADR 0024). Body = isi file mentah (bukan multipart) supaya bisa
 * dialirkan langsung ke R2 tanpa ditahan di memori Worker. Metadata lewat query:
 * `name`, `folder`, `width`, `height`. `Content-Length` wajib (batas ukuran & R2).
 * Jenis file diperiksa dari byte awal (`uploadVideo`). Origin dicek middleware.
 */
import { MAX_VIDEO_BYTES, uploadVideo } from '@allweb/core';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { audit } from '../../../../../lib/audit';
import { loadSite } from '../../../../../lib/site';

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
const fail = (status: number, message: string, path = '') =>
  json(status, { issues: [{ path, message }] });

const intOrUndefined = (value: string | null): number | undefined => {
  const n = value === null ? Number.NaN : Number(value);
  return Number.isInteger(n) ? n : undefined;
};

export const POST: APIRoute = async (context) => {
  const { params, request, url } = context;
  const loaded = await loadSite(params['slug']);
  if (!loaded) return fail(404, 'Situs tidak ditemukan');

  const lengthHeader = request.headers.get('content-length');
  const size = lengthHeader && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : Number.NaN;
  if (!Number.isFinite(size)) return fail(411, 'Ukuran file tidak diketahui', 'file');
  if (size > MAX_VIDEO_BYTES) {
    return fail(413, 'Video terlalu besar (maks 90 MB)', 'file');
  }
  if (!request.body) return fail(400, 'File kosong', 'file');

  const bucket = env.MEDIA;
  const result = await uploadVideo(
    loaded.scope,
    {
      // R2 butuh panjang pasti; FixedLengthStream juga menolak body yang tidak sesuai ukuran.
      put: (key, value, options) =>
        bucket.put(key, value.pipeThrough(new FixedLengthStream(size)), options),
      delete: (keys) => bucket.delete(keys),
    },
    {
      name: url.searchParams.get('name') ?? 'video',
      size,
      body: request.body,
      folder: url.searchParams.get('folder') ?? '',
      width: intOrUndefined(url.searchParams.get('width')),
      height: intOrUndefined(url.searchParams.get('height')),
    },
  );
  if (!result.ok) return json(422, { issues: result.issues });

  const m = result.value;
  await audit(context, {
    siteId: loaded.site.id,
    action: 'media.upload',
    entity: 'media',
    entityId: m.id,
    diff: { name: m.name, mime: m.mime, size: m.size, variants: 0 },
  });
  return json(201, { id: m.id, name: m.name });
};
