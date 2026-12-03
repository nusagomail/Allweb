/**
 * Content Security Policy situs publik (BLUEPRINT §11, ADR 0003 & 0012).
 *
 * Dua kebijakan, keduanya berlaku bersamaan (browser menegakkan semua kebijakan):
 * - Dari Astro (`security.csp`, dikirim sebagai header oleh adapter SSR): `script-src`/
 *   `style-src` berbasis hash + direktif sumber di bawah. Hash dihitung Astro untuk skrip/gaya
 *   miliknya; skrip inline kita (mode warna) lewat konfigurasi, CSS token tema lewat
 *   `Astro.csp` saat render.
 * - Dari middleware (`securityHeaders`): `frame-ancestors` dll. untuk SEMUA respons.
 *
 * Modul ini dibaca `astro.config.ts` (Node), jadi tidak boleh mengimpor `cloudflare:*`.
 */
import { EMBED_ORIGINS } from '@allweb/blocks/embed';

import { COLOR_MODE_INIT_SCRIPT_HASH } from '../theme/color-mode';

/** Turnstile (form kontak): skrip widget + iframe tantangan. */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/** Direktif selain script/style untuk `<meta>` CSP halaman. */
export const PAGE_CSP_DIRECTIVES = [
  "default-src 'self'",
  // Media disajikan dari origin sendiri (/media/...); data: untuk placeholder kecil.
  "img-src 'self' data:",
  "font-src 'self'",
  "media-src 'self'",
  `connect-src 'self' ${TURNSTILE_ORIGIN}`,
  `frame-src ${TURNSTILE_ORIGIN} ${EMBED_ORIGINS.join(' ')}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
] as const;

/** Sumber `script-src` selain hash yang dihitung Astro. */
export const SCRIPT_SRC_RESOURCES = ["'self'", TURNSTILE_ORIGIN] as const;
export const STYLE_SRC_RESOURCES = ["'self'"] as const;

type Sha = `sha256-${string}` | `sha384-${string}` | `sha512-${string}`;

/** Hash skrip inline milik kita yang tetap (tanpa tanda kutip, format konfigurasi Astro). */
export const INLINE_SCRIPT_HASHES: readonly Sha[] = [
  COLOR_MODE_INIT_SCRIPT_HASH.replace(/'/g, '') as Sha,
];

/** SHA-256 base64 untuk isi `<style>`/`<script>` inline (dipakai saat render). */
export async function cspHash(content: string): Promise<Sha> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  let bin = '';
  for (const byte of new Uint8Array(digest)) bin += String.fromCharCode(byte);
  return `sha256-${btoa(bin)}`;
}
