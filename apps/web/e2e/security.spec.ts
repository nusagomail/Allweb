import { expect, test, type APIResponse, type Page } from '@playwright/test';

// Keamanan publik (BLUEPRINT §11, ADR 0003 & 0012): security headers di semua respons,
// CSP berbasis hash (tanpa unsafe-inline) yang tidak memblokir apa pun milik situs sendiri.

const expectSecurityHeaders = (res: APIResponse) => {
  const h = res.headers();
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['permissions-policy']).toContain('camera=()');
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  // Lokal = HTTP; HSTS hanya dikirim lewat HTTPS.
  expect(h['strict-transport-security']).toBeUndefined();
};

/**
 * Kumpulkan pelanggaran CSP KEBIJAKAN KITA yang dilaporkan browser. Pesan dari iframe pihak
 * ketiga (YouTube, Turnstile) diabaikan: mereka punya CSP sendiri di luar kendali kita.
 */
function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (msg) => {
    const from = msg.location().url;
    const ours = from === '' || new URL(from).port === '4329';
    if (ours && /Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  return violations;
}

test.describe('security headers', () => {
  test('halaman HTML: CSP hash dari Astro + kebijakan tambahan, tanpa unsafe-inline', async ({
    request,
  }) => {
    const res = await request.get('/');
    expect(res.status()).toBe(200);
    expectSecurityHeaders(res);
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src 'self' [^;]*'sha256-/);
    expect(csp).toMatch(/style-src 'self' [^;]*'sha256-/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  test('juga di 404, redirect, robots, sitemap, llms, OG, media, dan situs tak dikenal', async ({
    request,
  }) => {
    for (const path of [
      '/tidak-ada',
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/og/id/site.png',
      '/media/00000000-0000-4000-8000-00000000000a/demo/hero.svg',
    ]) {
      const res = await request.get(path);
      expectSecurityHeaders(res);
    }
    const redirect = await request.get('/profil-lama', { maxRedirects: 0 });
    expect(redirect.status()).toBe(301);
    expectSecurityHeaders(redirect);
    const unknown = await request.get('/', { headers: { host: 'asing.localhost:4329' } });
    expect(unknown.status()).toBe(404);
    expectSecurityHeaders(unknown);
  });

  test('CSP khusus media tetap utuh (ditambah, bukan ditimpa)', async ({ request }) => {
    const res = await request.get('/media/00000000-0000-4000-8000-00000000000a/demo/hero.svg');
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('sandbox');
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

test.describe('CSP di browser', () => {
  for (const path of ['/', '/en/', '/blog/memulai-situs-pertama', '/tentang', '/blog', '/x-404']) {
    test(`tidak ada pelanggaran CSP: ${path}`, async ({ page }) => {
      const violations = watchCsp(page);
      await page.goto(path);
      // Bukan 'networkidle': embed & Turnstile (internet) membuat jaringan tidak pernah diam.
      // Tunggu island selesai hidrasi (Astro menghapus atribut `ssr` setelahnya).
      await page.waitForLoadState('load');
      // Island `client:visible` baru hidrasi saat terlihat: gulir ke setiap island.
      const visible = page.locator('astro-island[ssr][client="visible"]');
      for (let i = 0; i < 10 && (await visible.count()) > 0; i++) {
        // <astro-island> ber-display: contents, jadi gulir ke isinya.
        await visible.first().evaluate((el) => {
          (el.firstElementChild ?? el).scrollIntoView({ block: 'center' });
        });
        await page.waitForTimeout(200);
      }
      await page.waitForFunction(() => document.querySelector('astro-island[ssr]') === null);
      expect(violations).toEqual([]);
    });
  }

  test('skrip yang disisipkan (bukan milik situs) diblokir', async ({ page }) => {
    const violations = watchCsp(page);
    await page.goto('/');
    // Simulasi XSS: elemen <script> inline baru tanpa hash yang diizinkan.
    await page.addScriptTag({ content: 'window.__xss = true' }).catch(() => undefined);
    expect(await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss)).toBe(
      undefined,
    );
    await expect.poll(() => violations.length).toBeGreaterThan(0);
  });

  test('blok embed & galeri tanpa atribut style', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[style]')).toHaveCount(0);
    await expect(page.locator('.frame[data-aspect="16:9"]')).toHaveCount(1);
    const ratio = await page
      .locator('.frame[data-aspect="16:9"]')
      .evaluate((el) => getComputedStyle(el).aspectRatio);
    expect(ratio).toBe('16 / 9');
  });
});

test('path sangat panjang ditolak tanpa menyentuh database', async ({ request }) => {
  const res = await request.get(`/${'a'.repeat(1100)}`);
  expect(res.status()).toBe(404);
  expectSecurityHeaders(res);
});
