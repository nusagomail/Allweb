/**
 * Live chat di admin (ADR 0033): sambungan WebSocket admin ke Durable Object percakapan, dan
 * kabar perubahan status (ditutup/dibuka) ke pengunjung yang sedang tersambung.
 */
import { withSecurityHeaders } from '@allweb/core/security';
import { createDb, forSite, getSiteBySlug } from '@allweb/db';
import { getConversation, ROOM_HEADER } from '@allweb/module-chat';
import type { ChatStatus, SiteId } from '@allweb/db';
import { env as workerEnv } from 'cloudflare:workers';

import { identify } from './identity';

/** `/sites/<slug>/chat/<id>/socket` */
const AGENT_SOCKET = /^\/sites\/([a-z0-9-]{1,64})\/chat\/([0-9a-f-]{36})\/socket$/;

export const isAgentSocketPath = (pathname: string): boolean => AGENT_SOCKET.test(pathname);

function rooms(e: unknown = workerEnv): DurableObjectNamespace | null {
  const ns = (e as { CHAT_ROOM?: DurableObjectNamespace }).CHAT_ROOM;
  return ns ?? null;
}

const fail = (status: number, url: URL): Response =>
  withSecurityHeaders(
    new Response(status === 404 ? 'Not found' : 'Forbidden', {
      status,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    }),
    { https: url.protocol === 'https:' },
  );

/** Admin bergabung ke percakapan: JWT Access, Origin, situs & percakapan dicek dulu. */
export async function handleAgentSocket(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const match = AGENT_SOCKET.exec(url.pathname);
  if (!match || request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return fail(426, url);
  }
  const user = await identify(request);
  if (!user) return fail(403, url);
  if (request.headers.get('origin') !== url.origin) return fail(403, url);

  const ns = rooms(env);
  const db = createDb(env.DB);
  const site = await getSiteBySlug(db, match[1] ?? '');
  if (!ns || !site) return fail(404, url);
  const conversation = await getConversation(forSite(db, site.id), match[2] ?? '');
  if (!conversation) return fail(404, url);

  return ns.get(ns.idFromName(conversation.id)).fetch('https://chat-room/connect', {
    headers: {
      upgrade: 'websocket',
      [ROOM_HEADER.role]: 'agent',
      [ROOM_HEADER.site]: site.id,
      [ROOM_HEADER.conversation]: conversation.id,
      [ROOM_HEADER.agent]: user.email,
    },
  });
}

/** Kabari koneksi yang terbuka bahwa percakapan ditutup / dibuka lagi. Gagal = diabaikan. */
export async function announceStatus(
  siteId: SiteId,
  conversationId: string,
  status: ChatStatus,
): Promise<void> {
  const ns = rooms();
  if (!ns) return;
  try {
    await ns.get(ns.idFromName(conversationId)).fetch('https://chat-room/status', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [ROOM_HEADER.site]: siteId,
        [ROOM_HEADER.conversation]: conversationId,
      },
      body: JSON.stringify({ status }),
    });
  } catch (error) {
    console.warn(JSON.stringify({ msg: 'live-chat status announce failed', error: String(error) }));
  }
}
