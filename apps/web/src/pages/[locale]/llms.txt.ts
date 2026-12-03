/** `llms.txt` bahasa lain: `/<kode>/llms.txt`. Prefix bahasa default → 301 ke `/llms.txt`. */
import { localeSchema } from '@allweb/db';
import type { APIRoute } from 'astro';

import { buildLlmsTxt, llmsPath, llmsResponse } from '../../lib/llms';

export const GET: APIRoute = async ({ locals, params, url, redirect }) => {
  const { site } = locals;
  const parsed = localeSchema.safeParse(params['locale']);
  if (!parsed.success || !site.enabledLocales.includes(parsed.data)) {
    return new Response('Not found', { status: 404 });
  }
  if (parsed.data === site.defaultLocale) return redirect(llmsPath(parsed.data, site), 301);
  return llmsResponse(await buildLlmsTxt(site, parsed.data, url));
};
