/** File kunci IndexNow `/<kunci>.txt` (BLUEPRINT §9): membuktikan domain milik situs ini. */
import { indexNowKey } from '@allweb/core';
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ locals, params }) => {
  const key = indexNowKey(locals.site.id);
  if (params['key'] !== key) return new Response('Not found', { status: 404 });
  return new Response(key, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=86400',
    },
  });
};
