/** robots.txt dinamis per domain (BLUEPRINT §9, ADR 0010). */
import { canonicalOrigin, readSeoSettings, robotsTxt } from '@allweb/core';
import type { APIRoute } from 'astro';

import { isIndexable } from '../lib/seo';

export const GET: APIRoute = ({ locals, url }) => {
  const { site } = locals;
  const body = robotsTxt({
    origin: canonicalOrigin(site, url),
    policy: readSeoSettings(site.settings).aiBots ?? 'selective',
    indexable: isIndexable(site),
  });
  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
