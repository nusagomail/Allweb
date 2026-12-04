/**
 * Unggah satu media (multipart) dari media library admin (ADR 0023).
 * Field: `file` (asli), `variant` (0–3 WebP buatan browser), `folder`, `width`, `height`.
 * Isi file diperiksa ulang di server (`uploadMedia`: magic bytes, ukuran, rasio).
 * Origin sudah dicek middleware (hanya halaman admin sendiri).
 */
import { MAX_ORIGINAL_BYTES, MAX_VARIANT_BYTES, uploadMedia, type UploadFile } from '@allweb/core';
import { readFormLimited } from '@allweb/core/security';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { audit } from '../../../../lib/audit';
import { loadSite } from '../../../../lib/site';

/** Asli + 3 versi + ruang untuk field teks & batas multipart. */
const MAX_BYTES = MAX_ORIGINAL_BYTES + 3 * MAX_VARIANT_BYTES + 64 * 1024;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
const fail = (status: number, message: string, path = '') =>
  json(status, { issues: [{ path, message }] });

async function toUpload(value: FormDataEntryValue | null): Promise<UploadFile | null> {
  if (!value || typeof value === 'string') return null;
  return { name: value.name, bytes: new Uint8Array(await value.arrayBuffer()) };
}

const intOrUndefined = (value: FormDataEntryValue | null): number | undefined => {
  const n = typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isInteger(n) ? n : undefined;
};

export const POST: APIRoute = async (context) => {
  const { params, request } = context;
  const loaded = await loadSite(params['slug']);
  if (!loaded) return fail(404, 'Situs tidak ditemukan');

  const form = await readFormLimited(request, MAX_BYTES);
  if (!form) return fail(413, 'File terlalu besar atau data tidak valid', 'file');

  const original = await toUpload(form.get('file'));
  if (!original) return fail(400, 'Pilih file gambar', 'file');
  const variants: UploadFile[] = [];
  for (const entry of form.getAll('variant')) {
    const v = await toUpload(entry);
    if (v) variants.push(v);
  }
  const folder = form.get('folder');

  const result = await uploadMedia(loaded.scope, env.MEDIA, {
    original,
    variants,
    folder: typeof folder === 'string' ? folder : '',
    width: intOrUndefined(form.get('width')),
    height: intOrUndefined(form.get('height')),
  });
  if (!result.ok) return json(422, { issues: result.issues });

  const m = result.value;
  await audit(context, {
    siteId: loaded.site.id,
    action: 'media.upload',
    entity: 'media',
    entityId: m.id,
    diff: { name: m.name, mime: m.mime, size: m.size, variants: m.variants.length },
  });
  return json(201, { id: m.id, name: m.name });
};
