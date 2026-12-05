/**
 * Asisten AI untuk editor (ADR 0029, 0030): ringkasan, saran meta SEO, draf paragraf, dan
 * terjemahan (`task: 'translate'`, daftar teks berurutan). Hanya
 * mengembalikan saran; tidak menyimpan apa pun. Origin sudah dicek middleware.
 */
import { readBodyLimited } from '@allweb/core/security';
import {
  AI_FAILURE_MESSAGES,
  assistInputSchema,
  runAssist,
  runTranslate,
  translateInputSchema,
  type AiFailure,
  type AssistOutcome,
} from '@allweb/module-ai';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { aiSetup } from '../../../../../lib/ai';
import { loadSite } from '../../../../../lib/site';

const MAX_BYTES = 256 * 1024;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const STATUS: Record<AiFailure, number> = {
  not_configured: 503,
  module_off: 403,
  invalid: 422,
  quota_exceeded: 429,
  failed: 502,
};

export const POST: APIRoute = async ({ params, request }) => {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) {
    return json(415, { error: 'Format permintaan tidak didukung' });
  }
  const loaded = await loadSite(params['slug']);
  if (!loaded) return json(404, { error: 'Situs tidak ditemukan' });

  const raw = await readBodyLimited(request, MAX_BYTES);
  if (!raw) return json(413, { error: 'Teks terlalu panjang untuk AI' });
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json(400, { error: 'Data tidak valid' });
  }
  const ctx = { setup: aiSetup(), store: env.CACHE, site: loaded.site };
  const enabled = (l: string) => loaded.site.enabledLocales.includes(l);
  let outcome: AssistOutcome<unknown>;
  if ((body as { task?: unknown } | null)?.task === 'translate') {
    const input = translateInputSchema.safeParse(body);
    if (!input.success || !enabled(input.data.from) || !enabled(input.data.to)) {
      return json(400, {
        error: input.error?.issues[0]?.message ?? 'Bahasa tidak aktif di situs ini',
      });
    }
    outcome = await runTranslate(ctx, input.data);
  } else {
    const input = assistInputSchema.safeParse(body);
    if (!input.success || !enabled(input.data.locale)) {
      return json(400, { error: 'Permintaan AI tidak valid' });
    }
    outcome = await runAssist(ctx, input.data);
  }
  if (!outcome.ok) {
    return json(STATUS[outcome.reason], {
      error: AI_FAILURE_MESSAGES[outcome.reason],
      quota: outcome.quota,
    });
  }
  return json(200, { result: outcome.result, quota: outcome.quota });
};
