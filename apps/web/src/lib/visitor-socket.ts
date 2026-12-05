/**
 * Sambungan WebSocket pengunjung live chat (ADR 0033): `GET /api/live-chat/socket?c=<id>`
 * dengan subprotocol `allweb-chat.v1, token.<token>`. Ditangani di entry Worker (sebelum Astro)
 * karena respons 101 harus diteruskan apa adanya.
 *
 * Urutan pemeriksaan: hostname → situs aktif & live chat menyala → Origin sama → token di
 * subprotocol → rate limit → percakapan milik situs ini & token cocok → teruskan ke Durable
 * Object percakapan itu.
 */
import { decideHost, resolveTenant, withSecurityHeaders } from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import { findVisitorConversation, ROOM_HEADER, tokenFromProtocols } from '@allweb/module-chat';
import { z } from 'zod';

import { chatRooms, liveChatAllowed, liveChatAvailable } from './live-chat';

export const VISITOR_SOCKET_PATH = '/api/live-chat/socket';

const idSchema = z.uuid();

function fail(status: number, url: URL): Response {
  const res = new Response(status === 404 ? 'Not found' : 'Forbidden', {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
  return withSecurityHeaders(res, { https: url.protocol === 'https:' });
}

export async function handleVisitorSocket(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return fail(426, url);
  }
  const host = decideHost(url);
  if (host.kind !== 'ok') return fail(404, url);
  const db = createDb(env.DB);
  const site = await resolveTenant(host.hostname, { db, kv: env.CACHE });
  const rooms = chatRooms(env);
  if (site?.status !== 'active' || !rooms || !liveChatAvailable(site, env)) return fail(404, url);

  // Hanya dari halaman situs ini sendiri (browser selalu mengirim Origin untuk WebSocket).
  if (request.headers.get('origin') !== url.origin) return fail(403, url);
  const token = tokenFromProtocols(request.headers.get('sec-websocket-protocol'));
  const id = idSchema.safeParse(url.searchParams.get('c'));
  if (!token || !id.success) return fail(403, url);

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await liveChatAllowed(`socket:${site.id}:${ip}`, env))) return fail(403, url);

  const conversation = await findVisitorConversation(forSite(db, site.id), id.data, token);
  if (!conversation) return fail(404, url);

  const stub = rooms.get(rooms.idFromName(conversation.id));
  return stub.fetch('https://chat-room/connect', {
    headers: {
      upgrade: 'websocket',
      [ROOM_HEADER.role]: 'visitor',
      [ROOM_HEADER.site]: site.id,
      [ROOM_HEADER.conversation]: conversation.id,
    },
  });
}
