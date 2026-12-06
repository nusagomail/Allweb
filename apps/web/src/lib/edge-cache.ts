/**
 * Edge cache HTML lewat Cache API Workers (BLUEPRINT §5 langkah 4–5, ADR 0013).
 * Keputusan & kunci: `decideHtmlCache` (@allweb/core). Catatan: Cache API hanya aktif di
 * Custom Domain; di `*.workers.dev` (staging) `cache.put` tidak menyimpan apa pun.
 */
import { env } from 'cloudflare:workers';

import {
  BROWSER_HTML_CACHE_CONTROL,
  decideHtmlCache,
  edgeTtl,
  isStorable,
  nextScheduledPage,
  type ResolvedSite,
} from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import { nextScheduledPost } from '@allweb/module-blog';
import { nextScheduledProduct, shopModuleEnabled } from '@allweb/module-shop';

/** ID build (lihat astro.config.ts): HTML dari build lama tidak tersaji setelah deploy. */
export const BUILD_ID: string = __BUILD_ID__;

/** Header internal di salinan cache: cache-control asli untuk browser. */
const CLIENT_CC = 'x-allweb-client-cache-control';

export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS';

const cacheStorage = () => (caches as unknown as { default: Cache }).default;

function withStatus(response: Response, status: CacheStatus): Response {
  const out = new Response(response.body, response);
  out.headers.set('x-cache', status);
  return out;
}

async function nextScheduled(site: ResolvedSite, now: Date): Promise<Date | null> {
  const scope = forSite(createDb(env.DB), site.id);
  const [page, post, product] = await Promise.all([
    nextScheduledPage(scope, now),
    site.modules['blog'] === true ? nextScheduledPost(scope, now) : Promise.resolve(null),
    shopModuleEnabled(site) ? nextScheduledProduct(scope, now) : Promise.resolve(null),
  ]);
  const times = [page, post, product].flatMap((d) => (d ? [d.getTime()] : []));
  return times.length > 0 ? new Date(Math.min(...times)) : null;
}

export async function withEdgeCache(
  input: {
    request: Request;
    url: URL;
    site: ResolvedSite;
    contentVersion: number;
    waitUntil: (task: Promise<unknown>) => void;
  },
  render: () => Promise<Response>,
): Promise<Response> {
  const decision = decideHtmlCache({
    method: input.request.method,
    url: input.url,
    headers: input.request.headers,
    contentVersion: input.contentVersion,
    siteVersion: input.site.updatedAt,
    buildId: BUILD_ID,
  });
  if (decision.kind === 'bypass') return withStatus(await render(), 'BYPASS');

  const cache = cacheStorage();
  const key = new Request(decision.key);
  const hit = await cache.match(key);
  if (hit) {
    const out = withStatus(hit, 'HIT');
    out.headers.set('cache-control', hit.headers.get(CLIENT_CC) ?? BROWSER_HTML_CACHE_CONTROL);
    out.headers.delete(CLIENT_CC);
    return out;
  }

  const response = withStatus(await render(), 'MISS');
  if (!response.headers.has('cache-control')) {
    response.headers.set('cache-control', BROWSER_HTML_CACHE_CONTROL);
  }
  if (!isStorable(response)) return response;

  const now = new Date();
  const ttl = edgeTtl(now, await nextScheduled(input.site, now));
  const stored = new Response(response.clone().body, response);
  stored.headers.set(CLIENT_CC, response.headers.get('cache-control') ?? '');
  stored.headers.set('cache-control', `public, max-age=${String(ttl)}`);
  stored.headers.delete('x-cache');
  input.waitUntil(cache.put(key, stored));
  return response;
}
