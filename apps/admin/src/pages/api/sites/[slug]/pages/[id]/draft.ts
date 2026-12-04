/**
 * Simpan draf satu bahasa dari editor halaman (JSON). Validasi penuh di server
 * (`savePageDraft` → `parseBlock`). Origin sudah dicek middleware.
 */
import { localeSchema } from '@allweb/db';
import { readBodyLimited } from '@allweb/core/security';
import { savePageDraft } from '@allweb/core';
import type { APIRoute } from 'astro';

import { audit } from '../../../../../../lib/audit';
import { loadSite } from '../../../../../../lib/site';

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
  if (!loaded) return json(404, { issues: [{ path: '', message: 'Situs tidak ditemukan' }] });

  const raw = await readBodyLimited(request, MAX_BYTES);
  if (!raw) return json(413, { issues: [{ path: '', message: 'Isi halaman terlalu besar' }] });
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

  const pageId = params['id'] ?? '';
  const result = await savePageDraft(loaded.scope, pageId, locale.data, body, locals.user.email);
  if (!result.ok) {
    const missing = result.issues.some((i) => i.message === 'Halaman tidak ditemukan');
    return json(missing ? 404 : 422, { issues: result.issues });
  }
  await audit(context, {
    siteId: loaded.site.id,
    action: 'page.update',
    entity: 'page',
    entityId: pageId,
    diff: { locale: locale.data, blocks: result.value.blocks.length },
  });
  return json(200, { savedAt: result.value.updatedAt.toISOString() });
};
