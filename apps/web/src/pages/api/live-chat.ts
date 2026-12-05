/**
 * Mulai percakapan live chat (ADR 0033): `POST /api/live-chat` JSON
 * `{ locale, message, name?, email?, page?, transcript? }` → `{ id, token }`.
 * Pesan berikutnya lewat WebSocket `/api/live-chat/socket` (lib/visitor-socket.ts).
 * Penulisan data publik terbatas & tervalidasi (BLUEPRINT §11), seperti form kontak.
 */
import { readBodyLimited } from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import {
  buildChatNotificationEmail,
  hashToken,
  LIVE_CHAT_LIMITS,
  newVisitorToken,
  startChatSchema,
  startConversation,
} from '@allweb/module-chat';
import { readContactSettings } from '@allweb/module-contact';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { emailSender } from '../../lib/contact-config';
import { liveChatAllowed, liveChatAvailable } from '../../lib/live-chat';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const ERRORS = {
  off: {
    status: 503,
    id: 'Live chat belum aktif di situs ini.',
    en: 'Live chat is not available on this site.',
  },
  invalid: {
    status: 422,
    id: 'Tulis pesan 1–1000 karakter dan periksa email Anda.',
    en: 'Write a message of 1–1000 characters and check your email.',
  },
  busy: {
    status: 429,
    id: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
    en: 'Too many attempts. Please wait a moment.',
  },
  failed: {
    status: 500,
    id: 'Chat gagal dimulai. Coba lagi sebentar lagi.',
    en: 'Chat could not start. Please try again shortly.',
  },
} as const;

export const POST: APIRoute = async ({ request, locals, url }) => {
  const { site } = locals;
  const lang = locals.locale === 'en' ? 'en' : 'id';
  const fail = (reason: keyof typeof ERRORS): Response =>
    json({ error: ERRORS[reason][lang] }, ERRORS[reason].status);

  const type = request.headers.get('content-type') ?? '';
  const origin = request.headers.get('origin');
  if (!type.startsWith('application/json') || (origin !== null && origin !== url.origin)) {
    return json({ error: 'Forbidden' }, 403);
  }
  if (!liveChatAvailable(site)) return fail('off');

  const bytes = await readBodyLimited(request, LIVE_CHAT_LIMITS.startBytes);
  if (!bytes) return fail('invalid');
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return fail('invalid');
  }
  const input = startChatSchema.safeParse(raw);
  if (!input.success) return fail('invalid');

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await liveChatAllowed(`start:${site.id}:${ip}`))) return fail('busy');

  const token = newVisitorToken();
  let conversationId: string;
  try {
    const conversation = await startConversation(
      forSite(createDb(env.DB), site.id),
      input.data,
      await hashToken(token),
    );
    conversationId = conversation.id;
  } catch (error) {
    console.error(
      JSON.stringify({ msg: 'live-chat start failed', site: site.id, error: String(error) }),
    );
    return fail('failed');
  }

  // Email "chat baru" ke pemilik bila email notifikasi form kontak sudah dikonfigurasi (ADR 0009).
  const sender = emailSender();
  const to = readContactSettings(site.settings).notifyEmail;
  if (sender && to) {
    const email = buildChatNotificationEmail({
      siteName: site.name,
      from: sender.from,
      to,
      visitorName: input.data.name ?? null,
      visitorEmail: input.data.email ?? null,
      locale: input.data.locale,
      pageUrl: new URL(input.data.page, url.origin).toString(),
      message: input.data.message,
    });
    locals.cfContext.waitUntil(
      Promise.resolve(sender.send(email)).catch((error: unknown) => {
        console.warn(
          JSON.stringify({ msg: 'live-chat notify failed', site: site.id, error: String(error) }),
        );
      }),
    );
  }

  return json({ id: conversationId, token }, 201);
};

export const ALL: APIRoute = () => json({ error: 'Method not allowed' }, 405);
