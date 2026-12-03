/** `llms.txt` bahasa default situs (ADR 0011). */
import type { APIRoute } from 'astro';

import { buildLlmsTxt, llmsResponse } from '../lib/llms';

export const GET: APIRoute = async ({ locals, url }) =>
  llmsResponse(await buildLlmsTxt(locals.site, locals.site.defaultLocale, url));
