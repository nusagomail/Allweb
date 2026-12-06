import { expect, test, type APIRequestContext } from '@playwright/test';

// GEO (BLUEPRINT §9, ADR 0011): llms.txt dinamis + struktur artikel (ringkasan, FAQ, penulis).
// Data: packages/db/seed/local.sql & content-local.sql. Demo B: tanpa blog, bahasa default en.
const A = 'http://localhost:4329';
const B = 'http://situs-b.localhost:4329';

// Node tidak bisa me-resolve *.localhost; kirim ke localhost dengan header Host situs B.
const getB = (request: APIRequestContext, path: string) =>
  request.get(path, { headers: { host: 'situs-b.localhost:4329' } });

test.describe('llms.txt', () => {
  test('bahasa default: ringkasan, info bisnis, halaman, artikel, opsional', async ({
    request,
  }) => {
    const res = await request.get('/llms.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/plain');
    const txt = await res.text();
    const lines = txt.split('\n');
    expect(lines[0]).toBe('# Situs Demo A');
    expect(txt).toContain('> Situs contoh platform Allweb');
    expect(txt).toContain('- Nama resmi: PT Contoh Demo');
    expect(txt).toContain('- Alamat: Jl. Contoh No. 1, Jakarta');
    // Bagian sesuai urutan llmstxt.org.
    const headings = lines.filter((l) => l.startsWith('## '));
    expect(headings).toEqual(['## Halaman', '## Artikel terbaru', '## Produk', '## Optional']);
    expect(txt).toContain(`(${A}/shop/kaos-pantai)`);
    expect(txt).not.toContain('produk-draf');
    expect(txt).toContain(`- [Beranda](${A}/)`);
    expect(txt).toContain(`- [Tentang kami](${A}/tentang): Profil singkat tim kami.`);
    expect(txt).toContain(`(${A}/blog/memulai-situs-pertama): `);
    expect(txt).toContain(`(${A}/blog/hanya-indonesia)`);
    expect(txt).toContain(`- [Sitemap lengkap](${A}/sitemap-id.xml)`);
    expect(txt).toContain(`- [Versi English](${A}/en/llms.txt)`);
    // Draf, terjadwal, dan halaman belum terbit tidak boleh bocor.
    for (const hidden of ['/blog/draf', '/blog/terjadwal', '/rahasia', '/nanti']) {
      expect(txt).not.toContain(`${A}${hidden})`);
    }
  });

  test('bahasa lain di /<kode>/llms.txt; prefix default → 301; kode asing → 404', async ({
    request,
  }) => {
    const txt = await (await request.get('/en/llms.txt')).text();
    expect(txt.split('\n')[0]).toBe('# Situs Demo A');
    expect(txt).toContain('> Demo site of the Allweb platform');
    expect(txt).toContain('- Legal name: PT Contoh Demo');
    expect(txt).toContain(`- [About us](${A}/en/tentang): A short profile of our team.`);
    expect(txt).toContain(`(${A}/en/blog/memulai-situs-pertama)`);
    // Artikel tanpa terjemahan Inggris tidak ikut.
    expect(txt).not.toContain('hanya-indonesia');
    expect(txt).toContain(`- [Bahasa Indonesia version](${A}/llms.txt)`);

    const id = await request.get('/id/llms.txt', { maxRedirects: 0 });
    expect(id.status()).toBe(301);
    expect(id.headers()['location']).toMatch(/\/llms\.txt$/);
    expect((await request.get('/fr/llms.txt')).status()).toBe(404);
  });

  test('situs B: tanpa blog dan tanpa info bisnis, isi milik situs B saja', async ({ request }) => {
    const txt = await (await getB(request, '/llms.txt')).text();
    expect(txt.split('\n')[0]).toBe('# Situs Demo B');
    expect(txt).toContain(`- [Home](${B}/)`);
    expect(txt).not.toContain('## Latest articles');
    expect(txt).not.toContain('Legal name');
    expect(txt).not.toContain('Situs Demo A');
    expect(txt).toContain(`(${B}/id/llms.txt)`);
  });
});

test.describe('struktur artikel', () => {
  test('ringkasan berlabel, tanggal diperbarui, FAQ, dan penulis dengan profil', async ({
    page,
  }) => {
    await page.goto('/blog/memulai-situs-pertama');
    const summary = page.getByRole('region', { name: 'Ringkasan' });
    await expect(summary).toContainText('Langkah singkat');
    await expect(page.locator('time.updated')).toHaveText(/^Diperbarui /);
    await expect(page.getByRole('heading', { name: 'Pertanyaan umum' })).toBeVisible();

    const author = page.getByRole('complementary', { name: 'Tentang penulis' });
    const link = author.getByRole('link', { name: 'Portofolio' });
    await expect(link).toHaveAttribute('href', 'https://example.com/sari');
    await expect(link).toHaveAttribute('rel', /\bme\b/);

    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
      (t) => JSON.parse(t) as Record<string, unknown>,
    );
    const article = ld.find((d) => d['@type'] === 'BlogPosting');
    expect(article?.['author']).toMatchObject({
      '@type': 'Person',
      name: 'Sari Wulandari',
      description: 'Penulis dan desainer web.',
      sameAs: ['https://example.com/sari'],
    });
    expect(ld.some((d) => d['@type'] === 'FAQPage')).toBe(true);
  });

  test('artikel yang tidak diubah setelah terbit tidak menampilkan "Diperbarui"', async ({
    page,
  }) => {
    await page.goto('/blog/catatan-1');
    await expect(page.locator('article time')).toHaveCount(1);
    await expect(page.locator('time.updated')).toHaveCount(0);
  });
});
