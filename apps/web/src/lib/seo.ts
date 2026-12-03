/**
 * Aturan SEO yang bergantung pada environment Worker (ADR 0010).
 * Hanya production yang boleh diindeks; staging, preview, dan lokal selalu noindex.
 */
import { env } from 'cloudflare:workers';

import type { ResolvedSite } from '@allweb/core';

export function isIndexable(site: Pick<ResolvedSite, 'status'>): boolean {
  return env.APP_ENV === 'production' && site.status === 'active';
}
