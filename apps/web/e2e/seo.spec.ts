import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// Lokal memakai konfigurasi production (APP_ENV=production) → halaman boleh diindeks.
// Data: packages/db/seed/content-local.sql. Demo B: tanpa blog, bahasa default en.
const A = 'http://localhost:4329';
const B = 'http://situs-b.localhost:4329';

// Node tidak bisa me-resolve *.localhost; kirim ke localhost dengan header Host situs B.
const getB = (request: APIRequestContext, path: string, maxRedirects?: number) =>
  request.get(path, {
    headers: { host: 'situs-b.localhost:4329' },
    ...(maxRedirects === undefined ? {} : { maxRedirects }),
  });

const meta = (page: Page, attr: 'name' | 'property', key: string) =>
  page.locator(`meta[${attr}="${key}"]`).getAttribute('content');

const jsonLd = async (page: Page): Promise<Record<string, unknown>[]> =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
    (t) => JSON.parse(t) as Record<string, unknown>,
  );

test.describe('Meta SEO', () => {
  test('halaman: judul, deskripsi, canonical, hreflang, Open Graph', async ({ page }) => {
    await page.goto('/en/tentang');
    await expect(page).toHaveTitle('About us | Situs Demo A');
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
      `${A}/en/tentang`,
    );
    const alternates = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((els) =>
        els.map((el) => `${el.getAttribute('hreflang') ?? ''} ${el.getAttribute('href') ?? ''}`),
      );
    expect(alternates).toEqual([`id ${A}/tentang`, `en ${A}/en/tentang`, `x-default ${A}/tentang`]);
    expect(await meta(page, 'name', 'robots')).toMatch(/^index, follow/);
    expect(await meta(page, 'name', 'description')).toBeTruthy();
    expect(await meta(page, 'property', 'og:locale')).toBe('en_US');
    expect(await meta(page, 'property', 'og:url')).toBe(`${A}/en/tentang`);
    expect(await meta(page, 'name', 'twitter:card')).toBe('summary_large_image');
    const types = (await jsonLd(page)).map((j) => j['@type']);
    expect(types).toContain('BreadcrumbList');
  });

  test('beranda: JSON-LD WebSite + Organization', async ({ page }) => {
    await page.route(/youtube-nocookie\.com|challenges\.cloudflare\.com/, (r) => r.abort());
    await page.goto('/');
    const types = (await jsonLd(page)).map((j) => j['@type']);
    expect(types).toEqual(expect.arrayContaining(['WebSite', 'Organization']));
  });

  test('artikel: BlogPosting, og:type article, gambar OG PNG 1200×630', async ({
    page,
    request,
  }) => {
    await page.goto('/blog/memulai-situs-pertama');
    expect(await meta(page, 'property', 'og:type')).toBe('article');
    expect(await meta(page, 'property', 'article:section')).toBe('Tips');
    const article = (await jsonLd(page)).find((j) => j['@type'] === 'BlogPosting');
    expect(article).toMatchObject({ headline: 'Memulai situs pertama', inLanguage: 'id' });

    const image = await meta(page, 'property', 'og:image');
    expect(image).toMatch(/\/og\/id\/post\/memulai-situs-pertama\.png\?v=\d+$/);
    const res = await request.get(image ?? '');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
    expect(res.headers()['cache-control']).toContain('immutable');
    const png = await res.body();
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  test('gambar OG hanya untuk konten yang tampil publik', async ({ request }) => {
    for (const path of [
      '/og/id/page/rahasia.png',
      '/og/id/post/terjadwal.png',
      '/og/fr/site.png',
    ]) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
    expect((await getB(request, '/og/en/post/memulai-situs-pertama.png')).status()).toBe(404);
  });

  test('404 tidak diindeks', async ({ page }) => {
    await page.goto('/tidak-ada');
    expect(await meta(page, 'name', 'robots')).toBe('noindex, nofollow');
  });
});

test.describe('robots.txt & sitemap', () => {
  test('robots.txt: pelatih AI dilarang, pencari AI boleh, ada sitemap', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.headers()['content-type']).toContain('text/plain');
    const txt = await res.text();
    expect(txt).toContain('User-agent: GPTBot');
    expect(txt).not.toContain('OAI-SearchBot');
    expect(txt).toContain('Disallow: /api/');
    expect(txt).toContain(`Sitemap: ${A}/sitemap.xml`);
  });

  test('sitemap per bahasa: hanya konten publik, dengan hreflang', async ({ request }) => {
    const index = await (await request.get('/sitemap.xml')).text();
    expect(index).toContain(`<loc>${A}/sitemap-id.xml</loc>`);
    expect(index).toContain(`<loc>${A}/sitemap-en.xml</loc>`);

    const id = await (await request.get('/sitemap-id.xml')).text();
    for (const path of [
      '/',
      '/tentang',
      '/blog',
      '/blog/memulai-situs-pertama',
      '/blog/hanya-indonesia',
    ]) {
      expect(id, path).toContain(`<loc>${A}${path}</loc>`);
    }
    for (const slug of ['rahasia', 'nanti', 'terjadwal', 'draf']) expect(id).not.toContain(slug);
    expect(id).toContain(`hreflang="en" href="${A}/en/tentang"`);

    const en = await (await request.get('/sitemap-en.xml')).text();
    expect(en).toContain(`<loc>${A}/en/tentang</loc>`);
    expect(en).not.toContain('hanya-indonesia');
    expect((await request.get('/sitemap-fr.xml')).status()).toBe(404);
  });

  test('situs tanpa blog: sitemap tanpa /blog', async ({ request }) => {
    const en = await (await getB(request, '/sitemap-en.xml')).text();
    expect(en).toContain(`<loc>${B}/</loc>`);
    expect(en).not.toContain('/blog');
  });
});

test.describe('Redirect & IndexNow', () => {
  test('redirect dari tabel (301 & 302) dan garis miring di akhir', async ({ request }) => {
    const check = async (from: string, status: number, to: string) => {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(status);
      const location = new URL(res.headers()['location'] ?? '', 'http://x');
      expect(location.pathname + location.search).toBe(to);
    };
    await check('/profil-lama', 301, '/tentang');
    await check('/promo', 302, '/blog');
    await check('/tentang/?a=1', 301, '/tentang?a=1');
    expect((await getB(request, '/profil-lama', 0)).status()).toBe(404);
  });

  test('file kunci IndexNow hanya untuk situs pemiliknya', async ({ request }) => {
    const key = '0000000000004000800000000000000a';
    const res = await request.get(`/${key}.txt`);
    expect(res.status()).toBe(200);
    expect(await res.text()).toBe(key);
    expect((await getB(request, `/${key}.txt`)).status()).toBe(404);
  });
});
