import { expect, test } from '@playwright/test';

// Jawaban cek koneksi domain untuk admin (ADR 0018).
test.describe('Cek koneksi domain', () => {
  test('menjawab id situs (juga situs draf); host asing → 404', async ({ request }) => {
    const get = (host: string) =>
      request.get('http://localhost:4329/.well-known/allweb-site', { headers: { host } });
    const a = await get('localhost:4329');
    expect(a.status()).toBe(200);
    expect(await a.text()).toBe('00000000-0000-4000-8000-00000000000a');
    expect(a.headers()['cache-control']).toBe('no-store');
    expect(await (await get('draft.localhost:4329')).text()).toBe(
      '00000000-0000-4000-8000-00000000000c',
    );
    expect((await get('tidak-terdaftar.localhost:4329')).status()).toBe(404);
  });
});
