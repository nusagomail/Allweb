/**
 * Chatbot situs (ADR 0032): `POST /api/chat` JSON `{ question, locale }` →
 * `{ answer, sources }`. Situs ditentukan server dari hostname (middleware), jadi pencarian
 * hanya pernah menyentuh konten situs ini. Tidak menulis ke database.
 */
import { readBodyLimited } from '@allweb/core';
import { AI_FAILURE_MESSAGES, runChat, type ChatResult } from '@allweb/module-ai';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { chatAllowed, chatRetriever, chatSetup } from '../../lib/chat';

const MAX_BODY_BYTES = 4 * 1024;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const FAILURE: Record<
  Exclude<ChatResult, { ok: true }>['reason'],
  { status: number; id: string; en: string }
> = {
  not_configured: {
    status: 503,
    id: 'Chat belum aktif di situs ini.',
    en: 'Chat is not available on this site.',
  },
  module_off: {
    status: 503,
    id: 'Chat belum aktif di situs ini.',
    en: 'Chat is not available on this site.',
  },
  invalid: {
    status: 422,
    id: 'Tulis pertanyaan 2–500 karakter.',
    en: 'Please write a question of 2–500 characters.',
  },
  quota_exceeded: {
    status: 429,
    id: 'Chat sedang ramai hari ini. Coba lagi besok.',
    en: 'Chat is busy today. Please try again tomorrow.',
  },
  busy: {
    status: 429,
    id: 'Terlalu banyak pertanyaan. Tunggu sebentar lalu coba lagi.',
    en: 'Too many questions. Please wait a moment.',
  },
  failed: {
    status: 502,
    id: AI_FAILURE_MESSAGES.failed,
    en: 'The assistant cannot answer right now. Please try again shortly.',
  },
};

export const POST: APIRoute = async ({ request, locals, url }) => {
  const { site } = locals;
  const lang = locals.locale === 'en' ? 'en' : 'id';
  const fail = (reason: keyof typeof FAILURE): Response =>
    json({ error: FAILURE[reason][lang] }, FAILURE[reason].status);

  // JSON saja, dari halaman situs ini sendiri (form lintas situs tidak bisa mengirim JSON).
  const type = request.headers.get('content-type') ?? '';
  const origin = request.headers.get('origin');
  if (!type.startsWith('application/json') || (origin !== null && origin !== url.origin)) {
    return json({ error: 'Forbidden' }, 403);
  }
  const bytes = await readBodyLimited(request, MAX_BODY_BYTES);
  if (!bytes) return fail('invalid');
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return fail('invalid');
  }

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await chatAllowed(`${site.id}:${ip}`))) return fail('busy');

  const setup = chatSetup();
  const result = await runChat({
    setup,
    store: env.CACHE,
    site,
    retriever: chatRetriever(site, setup),
    input,
  });
  if (!result.ok) return fail(result.reason);
  return json({ answer: result.answer, sources: result.sources });
};

export const ALL: APIRoute = () => json({ error: 'Method not allowed' }, 405);
