/**
 * Security headers untuk setiap respons `apps/web` (BLUEPRINT §5 langkah 6, §11; ADR 0012).
 * Header lain yang sudah diatur rute tidak ditimpa. CSP selalu DITAMBAHKAN sebagai kebijakan
 * kedua (dipisah koma): CSP hash dari Astro / CSP khusus `/media` tetap utuh, dan browser
 * menegakkan semua kebijakan sekaligus.
 */

/** CSP tambahan untuk semua respons (di luar script/style yang diurus Astro). */
export const HEADER_CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";

/** HSTS tanpa `includeSubDomains`/`preload`: subdomain milik pelanggan belum tentu HTTPS. */
export const HSTS = 'max-age=31536000';

export const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'payment=()',
  'usb=()',
  'serial=()',
  'bluetooth=()',
  'browsing-topics=()',
].join(', ');

export function securityHeaders(opts: { https: boolean }): Record<string, string> {
  return {
    'content-security-policy': HEADER_CSP,
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': PERMISSIONS_POLICY,
    'cross-origin-opener-policy': 'same-origin',
    ...(opts.https ? { 'strict-transport-security': HSTS } : {}),
  };
}

/**
 * Pasang security headers ke respons. Respons dengan header immutable (mis. dari
 * `Response.redirect`) disalin dulu.
 */
export function withSecurityHeaders(response: Response, opts: { https: boolean }): Response {
  const entries = Object.entries(securityHeaders(opts));
  const apply = (headers: Headers) => {
    for (const [name, value] of entries) {
      if (name === 'content-security-policy') headers.append(name, value);
      else if (!headers.has(name)) headers.set(name, value);
    }
  };
  try {
    apply(response.headers);
    return response;
  } catch {
    const copy = new Response(response.body, response);
    apply(copy.headers);
    return copy;
  }
}
