/** Pratinjau halaman (ADR 0015): token lalu alihkan ke situs publik. */
import type { APIRoute } from 'astro';

import { previewRedirect } from '../../../../../lib/preview';

export const GET: APIRoute = (context) => previewRedirect(context, 'page');
