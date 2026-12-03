/**
 * Rasterisasi SVG → PNG dengan resvg (WebAssembly), tanpa font sistem.
 * Modul wasm & font diberikan pemanggil, karena cara memuatnya berbeda di Worker (import
 * modul) dan di tes Node (baca file).
 */
import { initWasm, Resvg } from '@resvg/resvg-wasm';

import { OG_FONT_FAMILY, OG_WIDTH } from './template';

let ready: Promise<void> | null = null;

export interface OgAssets {
  wasm: WebAssembly.Module | ArrayBuffer | Uint8Array;
  font: ArrayBuffer | Uint8Array;
}

export async function renderPng(svg: string, assets: OgAssets): Promise<Uint8Array<ArrayBuffer>> {
  ready ??= initWasm(assets.wasm).catch((err: unknown) => {
    ready = null;
    throw err;
  });
  await ready;
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: OG_WIDTH },
    font: {
      fontBuffers: [assets.font instanceof Uint8Array ? assets.font : new Uint8Array(assets.font)],
      loadSystemFonts: false,
      defaultFontFamily: OG_FONT_FAMILY,
    },
  });
  const png = resvg.render().asPng();
  resvg.free();
  return new Uint8Array(png);
}
