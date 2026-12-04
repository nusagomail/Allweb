import { expect, test, type APIRequestContext } from '@playwright/test';

// Edge cache HTML (ADR 0013). Preview lokal (Miniflare) menjalankan Cache API sungguhan,
// jadi permintaan kedua untuk URL yang sama harus HIT.

const getTwice = async (request: APIRequestContext, path: string) => {
  const first = await request.get(path);
  const second = await request.get(path);
  return { first, second };
};

test.describe('Edge cache HTML', () => {
  test('permintaan kedua diambil dari cache dengan isi yang sama', async ({ request }) => {
    const { first, second } = await getTwice(request, '/tentang');
    expect(first.status()).toBe(200);
    expect(['MISS', 'HIT']).toContain(first.headers()['x-cache']);
    expect(second.headers()['x-cache']).toBe('HIT');
    expect(await second.text()).toBe(await first.text());
  });

  test('salinan dari cache tetap membawa header keamanan, CSP tidak dobel', async ({ request }) => {
    const { second } = await getTwice(request, '/blog');
    expect(second.headers()['x-cache']).toBe('HIT');
    const headers = second.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cache-control']).toBe('public, max-age=0, must-revalidate');
    const csp = second
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'content-security-policy');
    const frameAncestors =
      csp
        .map((h) => h.value)
        .join(', ')
        .match(/frame-ancestors/g) ?? [];
    expect(frameAncestors).toHaveLength(1);
  });

  test('parameter pelacak diabaikan; parameter lain melewati cache', async ({ request }) => {
    await request.get('/blog/memulai-situs-pertama');
    const tracked = await request.get('/blog/memulai-situs-pertama?utm_source=x&fbclid=1');
    expect(tracked.headers()['x-cache']).toBe('HIT');
    const other = await request.get('/tentang?contact=sent');
    expect(other.headers()['x-cache']).toBe('BYPASS');
  });

  test('API, gambar OG, dan halaman tidak ditemukan tidak di-cache', async ({ request }) => {
    for (const path of ['/og/id/site.png', '/media/tidak-ada.png']) {
      expect((await request.get(path)).headers()['x-cache'], path).toBe('BYPASS');
    }
    const { first, second } = await getTwice(request, '/tidak-ada-sama-sekali');
    expect(first.status()).toBe(404);
    expect(second.headers()['x-cache']).not.toBe('HIT');
  });
});
