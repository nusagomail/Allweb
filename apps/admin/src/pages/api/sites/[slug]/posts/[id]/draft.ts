/**
 * Simpan draf satu bahasa dari editor artikel (JSON, ADR 0016). Validasi penuh di server
 * (`savePostDraft`: Zod + rich text). Origin sudah dicek middleware.
 */
import { readBodyLimited } from '@allweb/core/security';
import { localeSchema } from '@allweb/db';
import { savePostDraft } from '@allweb/module-blog';
import type { APIRoute } from 'astro';

import { audit } from '../../../../../../lib/audit';
import { blogEnabled, loadSite } from '../../../../../../lib/site';

const MAX_BYTES = 512 * 1024;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

export const POST: APIRoute = async (context) => {
  const { params, request, locals } = context;
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) {
    return json(415, { issues: [{ path: '', message: 'Format permintaan tidak didukung' }] });
  }
  const loaded = await loadSite(params['slug']);
  if (!loaded || !blogEnabled(loaded.site)) {
    return json(404, { issues: [{ path: '', message: 'Situs tidak ditemukan' }] });
  }

  const raw = await readBodyLimited(request, MAX_BYTES);
  if (!raw) return json(413, { issues: [{ path: '', message: 'Isi artikel terlalu besar' }] });
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json(400, { issues: [{ path: '', message: 'Data tidak valid' }] });
  }

  const locale = localeSchema.safeParse((body as { locale?: unknown } | null)?.locale);
  if (!locale.success || !loaded.site.enabledLocales.includes(locale.data)) {
    return json(400, { issues: [{ path: '', message: 'Bahasa tidak aktif di situs ini' }] });
  }

  const postId = params['id'] ?? '';
  const result = await savePostDraft(loaded.scope, postId, locale.data, body, locals.user.email);
  if (!result.ok) {
    const missing = result.issues.some((i) => i.message === 'Artikel tidak ditemukan');
    return json(missing ? 404 : 422, { issues: result.issues });
  }
  await audit(context, {
    siteId: loaded.site.id,
    action: 'post.update',
    entity: 'post',
    entityId: postId,
    diff: { locale: locale.data },
  });
  return json(200, { savedAt: result.value.updatedAt.toISOString() });
};
