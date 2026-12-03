/**
 * Gambar Open Graph otomatis (ADR 0010): SVG dari templat → PNG (resvg wasm).
 * Hasil di-cache di edge (Cache API) dan browser; URL membawa `?v=<versi konten>`.
 */
import wasm from '@resvg/resvg-wasm/index_bg.wasm?module';

import font from '@allweb/core/og/inter-bold-latin.bin';
import { ogSvg, renderPng, type OgTemplateInput } from '@allweb/core/og';

const IMMUTABLE = 'public, max-age=31536000, immutable';

export async function ogResponse(
  request: Request,
  opts: { version: number; build: () => Promise<OgTemplateInput | null> },
): Promise<Response> {
  const url = new URL(request.url);
  const current = url.searchParams.get('v') === String(opts.version);
  // Cache API Workers: `caches.default` (tipe DOM tidak mengenalnya).
  const cache = (caches as unknown as { default: Cache }).default;
  if (current) {
    const hit = await cache.match(request);
    if (hit) return hit;
  }

  const input = await opts.build();
  if (!input) return new Response('Not found', { status: 404 });
  const png = await renderPng(ogSvg(input), { wasm, font });
  const response = new Response(png, {
    headers: {
      'content-type': 'image/png',
      // Versi lama/tanpa versi: cache singkat supaya cepat menyusul konten terbaru.
      'cache-control': current ? IMMUTABLE : 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    },
  });
  if (current) await cache.put(request, response.clone());
  return response;
}
