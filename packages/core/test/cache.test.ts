import { describe, expect, it } from 'vitest';

import { decideHtmlCache, EDGE_TTL_MAX, EDGE_TTL_MIN, edgeTtl, isStorable } from '../src';

const decide = (
  path: string,
  over: { method?: string; headers?: HeadersInit; cv?: number; sv?: number } = {},
) =>
  decideHtmlCache({
    method: over.method ?? 'GET',
    url: new URL(`https://contoh.id${path}`),
    headers: new Headers(over.headers),
    contentVersion: over.cv ?? 3,
    siteVersion: over.sv ?? 7,
    buildId: 'b1',
  });

describe('decideHtmlCache', () => {
  it('kunci = origin + path + versi konten + versi pengaturan situs + build', () => {
    expect(decide('/tentang')).toEqual({
      kind: 'cache',
      key: 'https://contoh.id/tentang?__cv=3&__s=7&__b=b1',
    });
  });

  it('pengaturan situs berubah → kunci baru (data situs lama tidak tercampur)', () => {
    const a = decide('/tentang');
    const b = decide('/tentang', { sv: 8 });
    expect(a.kind === 'cache' && b.kind === 'cache' && a.key !== b.key).toBe(true);
  });

  it('publish (versi naik) dan deploy (build baru) menghasilkan kunci baru', () => {
    const a = decide('/tentang');
    const b = decide('/tentang', { cv: 4 });
    expect(a.kind === 'cache' && b.kind === 'cache' && a.key !== b.key).toBe(true);
    const c = decideHtmlCache({
      method: 'GET',
      url: new URL('https://contoh.id/tentang'),
      headers: new Headers(),
      contentVersion: 3,
      siteVersion: 7,
      buildId: 'b2',
    });
    expect(c.kind === 'cache' && a.kind === 'cache' && c.key !== a.key).toBe(true);
  });

  it('parameter pelacakan dibuang dari kunci (tetap kena cache)', () => {
    expect(decide('/?utm_source=ig&utm_medium=social&fbclid=abc&gclid=x')).toEqual(decide('/'));
  });

  it.each([
    ['/?contact=sent&form=kontak', 'query'],
    ['/blog?q=x', 'query'],
    ['/api/contact', 'path'],
    ['/og/id/site.png', 'path'],
    ['/media/a/b.svg', 'path'],
    ['/_astro/x.css', 'path'],
  ])('%s → bypass (%s)', (path, reason) => {
    expect(decide(path)).toEqual({ kind: 'bypass', reason });
  });

  it('selain GET dan request ber-Authorization → bypass', () => {
    expect(decide('/', { method: 'POST' })).toEqual({ kind: 'bypass', reason: 'method' });
    expect(decide('/', { method: 'HEAD' })).toEqual({ kind: 'bypass', reason: 'method' });
    expect(decide('/', { headers: { authorization: 'Bearer x' } })).toEqual({
      kind: 'bypass',
      reason: 'auth',
    });
  });
});

describe('edgeTtl', () => {
  const now = new Date('2026-12-04T00:00:00Z');
  it('tanpa konten terjadwal: maksimum', () => {
    expect(edgeTtl(now, null)).toBe(EDGE_TTL_MAX);
  });
  it('berhenti tepat sebelum konten terjadwal terbit', () => {
    expect(edgeTtl(now, new Date('2026-12-04T00:10:00Z'))).toBe(600);
    expect(edgeTtl(now, new Date('2026-12-04T00:00:05Z'))).toBe(EDGE_TTL_MIN);
    expect(edgeTtl(now, new Date('2027-01-01T00:00:00Z'))).toBe(EDGE_TTL_MAX);
  });
});

describe('isStorable', () => {
  it.each([
    [new Response('x'), true],
    [new Response('x', { status: 404 }), false],
    [new Response(null, { status: 301, headers: { location: '/' } }), false],
    [new Response('x', { headers: { 'set-cookie': 'a=1' } }), false],
    [new Response('x', { headers: { 'cache-control': 'no-store' } }), false],
    [new Response('x', { headers: { 'cache-control': 'private, max-age=60' } }), false],
    [new Response('x', { headers: { 'cache-control': 'public, max-age=3600' } }), true],
  ])('%#', (res, ok) => {
    expect(isStorable(res)).toBe(ok);
  });
});
