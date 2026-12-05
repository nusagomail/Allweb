/** Jumlah percakapan live chat yang belum dibaca (semua situs), untuk pemberitahuan admin. */
import { countUnreadChatsBySite, createDb } from '@allweb/db';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const GET: APIRoute = async () => {
  const unread = await countUnreadChatsBySite(createDb(env.DB));
  const total = [...unread.values()].reduce((a, b) => a + b, 0);
  return new Response(JSON.stringify({ total }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
};
