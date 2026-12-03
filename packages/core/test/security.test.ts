import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  COLOR_MODE_INIT_SCRIPT,
  cspHash,
  HEADER_CSP,
  INLINE_SCRIPT_HASHES,
  PAGE_CSP_DIRECTIVES,
  readBodyLimited,
  readFormLimited,
  securityHeaders,
  withSecurityHeaders,
} from '../src';

describe('CSP', () => {
  it('cspHash sama dengan SHA-256 base64 standar', async () => {
    const css = ':root{--color-bg:#fff}';
    const expected = createHash('sha256').update(css).digest('base64');
    expect(await cspHash(css)).toBe(`sha256-${expected}`);
  });

  it('skrip mode warna diizinkan lewat hash, bukan unsafe-inline', async () => {
    expect(INLINE_SCRIPT_HASHES).toContain(await cspHash(COLOR_MODE_INIT_SCRIPT));
    const all = PAGE_CSP_DIRECTIVES.join(';');
    expect(all).not.toContain('unsafe-inline');
    expect(all).not.toContain('unsafe-eval');
    expect(all).toContain("object-src 'none'");
    expect(all).toMatch(/frame-src [^;]*https:\/\/www\.youtube-nocookie\.com/);
  });
});

describe('security headers', () => {
  it('lengkap; HSTS hanya di HTTPS', () => {
    const h = securityHeaders({ https: true });
    expect(h).toMatchObject({
      'content-security-policy': HEADER_CSP,
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'strict-transport-security': 'max-age=31536000',
    });
    expect(HEADER_CSP).toContain("frame-ancestors 'none'");
    expect(h['permissions-policy']).toContain('camera=()');
    expect(securityHeaders({ https: false })).not.toHaveProperty('strict-transport-security');
  });

  it('CSP yang sudah ada ditambah (bukan ditimpa); header lain tidak ditimpa', () => {
    const res = new Response('x', {
      headers: {
        'content-security-policy': "default-src 'none'",
        'referrer-policy': 'no-referrer',
      },
    });
    const out = withSecurityHeaders(res, { https: true });
    expect(out.headers.get('content-security-policy')).toBe(`default-src 'none', ${HEADER_CSP}`);
    expect(out.headers.get('referrer-policy')).toBe('no-referrer');
    expect(out.headers.get('x-frame-options')).toBe('DENY');
  });

  it('respons dengan header immutable (Response.redirect) disalin', () => {
    const out = withSecurityHeaders(Response.redirect('https://a.test/x', 301), { https: true });
    expect(out.status).toBe(301);
    expect(out.headers.get('location')).toBe('https://a.test/x');
    expect(out.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('batas ukuran body', () => {
  const streamOf = (size: number) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        for (let sent = 0; sent < size; sent += 1000) c.enqueue(new Uint8Array(1000));
        c.close();
      },
    });
  const post = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request('https://a.test/api', {
      method: 'POST',
      body,
      headers,
      // Body berupa stream wajib half-duplex.
      ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
    });

  it('menolak body besar walau tanpa Content-Length (chunked)', async () => {
    expect(await readBodyLimited(post(streamOf(20_000)), 16_384)).toBeNull();
    expect((await readBodyLimited(post(streamOf(5_000)), 16_384))?.byteLength).toBe(5_000);
  });

  it('Content-Length yang terlalu besar ditolak tanpa membaca', async () => {
    const req = post('x', { 'content-length': '999999' });
    expect(await readBodyLimited(req, 16_384)).toBeNull();
  });

  it('readFormLimited: hanya form, dalam batas', async () => {
    const ok = await readFormLimited(
      post('name=Budi&message=Halo', { 'content-type': 'application/x-www-form-urlencoded' }),
      1024,
    );
    expect(ok?.get('name')).toBe('Budi');
    expect(await readFormLimited(post('{}', { 'content-type': 'application/json' }), 1024)).toBe(
      null,
    );
    expect(
      await readFormLimited(
        post('a='.padEnd(2000, 'x'), { 'content-type': 'application/x-www-form-urlencoded' }),
        1024,
      ),
    ).toBeNull();
  });
});
