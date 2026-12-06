import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import {
  AI_SEARCH_BOTS,
  AI_TRAINING_BOTS,
  articleJsonLd,
  productJsonLd,
  breadcrumbJsonLd,
  buildSeo,
  clampDescription,
  indexNowKey,
  INDEXNOW_ENDPOINT,
  organizationJsonLd,
  readSeoSettings,
  robotsTxt,
  sitemapIndexXml,
  submitIndexNow,
  urlsetXml,
} from '../src';
import { ogSvg, OG_HEIGHT, OG_WIDTH, renderPng, wrapText } from '../src/og';

const site = {
  name: 'Situs Demo A',
  defaultLocale: 'id' as const,
  enabledLocales: ['id', 'en'] as const,
};
const base = {
  site,
  origin: 'https://contoh.id',
  title: 'Tentang kami | Situs Demo A',
  indexable: true,
};

describe('buildSeo', () => {
  it('canonical, hreflang + x-default, Open Graph', () => {
    const seo = buildSeo({ ...base, locale: 'en', path: '/tentang', description: 'Halo' });
    expect(seo.canonical).toBe('https://contoh.id/en/tentang');
    expect(seo.alternates).toEqual([
      { hreflang: 'id', href: 'https://contoh.id/tentang' },
      { hreflang: 'en', href: 'https://contoh.id/en/tentang' },
      { hreflang: 'x-default', href: 'https://contoh.id/tentang' },
    ]);
    expect(seo.og).toMatchObject({
      type: 'website',
      url: 'https://contoh.id/en/tentang',
      locale: 'en_US',
      localeAlternates: ['id_ID'],
      siteName: 'Situs Demo A',
    });
    expect(seo.robots).toMatch(/^index, follow/);
    expect(seo.twitterCard).toBe('summary');
  });

  it('beranda bahasa lain berakhiran /, satu bahasa saja → tanpa hreflang', () => {
    expect(buildSeo({ ...base, locale: 'en', path: '/' }).canonical).toBe('https://contoh.id/en/');
    const one = buildSeo({ ...base, locale: 'id', path: '/x', locales: ['id'] });
    expect(one.alternates).toEqual([]);
    expect(one.og.localeAlternates).toEqual([]);
  });

  it('x-default ke bahasa yang tersedia bila bahasa default tidak ada', () => {
    const seo = buildSeo({
      ...base,
      site: { ...site, enabledLocales: ['id', 'en'] },
      locale: 'en',
      path: '/p',
      locales: ['en'],
    });
    expect(seo.alternates).toEqual([]);
  });

  it('deskripsi: cadangan berurutan dan dipotong rapi', () => {
    expect(
      buildSeo({ ...base, locale: 'id', path: '/', fallbackDescription: 'Situs kami' }).description,
    ).toBe('Situs kami');
    expect(buildSeo({ ...base, locale: 'id', path: '/', description: '  ' }).description).toBe(
      'Situs Demo A',
    );
    const long = clampDescription('kata '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith('kata…')).toBe(true);
  });

  it('noindex untuk staging, artikel, dan gambar', () => {
    const seo = buildSeo({
      ...base,
      indexable: false,
      locale: 'id',
      path: '/blog/a',
      type: 'article',
      image: { url: 'https://contoh.id/og.png', width: 1200, height: 630, alt: 'x' },
      article: { publishedAt: new Date('2026-01-02T00:00:00Z'), tags: ['desain'] },
    });
    expect(seo.robots).toBe('noindex, nofollow');
    expect(seo.twitterCard).toBe('summary_large_image');
    expect(seo.article).toEqual({ publishedTime: '2026-01-02T00:00:00.000Z', tags: ['desain'] });
  });
});

describe('robots.txt', () => {
  const origin = 'https://contoh.id';
  it('pilih-pilih (default): pelatih AI dilarang, pencari AI boleh', () => {
    const txt = robotsTxt({ origin, policy: 'selective', indexable: true });
    for (const bot of AI_TRAINING_BOTS) expect(txt).toContain(`User-agent: ${bot}\n`);
    for (const bot of AI_SEARCH_BOTS) expect(txt).not.toContain(bot);
    expect(txt).toContain('User-agent: *\nAllow: /\nDisallow: /api/');
    expect(txt).toContain('Sitemap: https://contoh.id/sitemap.xml');
  });
  it('izinkan semua / blokir semua / staging', () => {
    expect(robotsTxt({ origin, policy: 'allow', indexable: true })).not.toContain('GPTBot');
    const block = robotsTxt({ origin, policy: 'block', indexable: true });
    expect(block).toContain('User-agent: GPTBot');
    expect(block).toContain('User-agent: OAI-SearchBot');
    expect(robotsTxt({ origin, policy: 'allow', indexable: false })).toBe(
      'User-agent: *\nDisallow: /\n',
    );
  });
});

describe('pengaturan SEO situs', () => {
  it('isian valid dibaca, isian rusak diabaikan', () => {
    expect(readSeoSettings({ seo: { aiBots: 'block', description: { id: 'Hai' } } })).toEqual({
      aiBots: 'block',
      description: { id: 'Hai' },
    });
    expect(readSeoSettings({ seo: { aiBots: 'semua' } })).toEqual({});
    expect(readSeoSettings({})).toEqual({});
  });
});

describe('sitemap', () => {
  it('urlset dengan alternatif hreflang dan karakter di-escape', () => {
    const xml = urlsetXml([
      {
        loc: 'https://contoh.id/a?b=1&c=2',
        lastmod: new Date('2026-12-01T00:00:00Z'),
        alternates: [{ hreflang: 'en', href: 'https://contoh.id/en/a' }],
      },
    ]);
    expect(xml).toContain('<loc>https://contoh.id/a?b=1&amp;c=2</loc>');
    expect(xml).toContain('<lastmod>2026-12-01T00:00:00.000Z</lastmod>');
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://contoh.id/en/a"/>',
    );
    expect(sitemapIndexXml([{ loc: 'https://contoh.id/sitemap-id.xml' }])).toContain(
      '<sitemap><loc>https://contoh.id/sitemap-id.xml</loc></sitemap>',
    );
  });
});

describe('JSON-LD', () => {
  it('organisasi, breadcrumb, artikel', () => {
    expect(
      organizationJsonLd({
        name: 'A',
        url: 'https://contoh.id/',
        organization: { type: 'LocalBusiness', telephone: '+62 21 123' },
      }),
    ).toMatchObject({
      '@type': 'LocalBusiness',
      telephone: '+62 21 123',
      url: 'https://contoh.id/',
    });
    expect(
      breadcrumbJsonLd([
        { name: 'Beranda', url: 'https://contoh.id/' },
        { name: 'Blog', url: 'https://contoh.id/blog' },
      ]),
    ).toMatchObject({ itemListElement: [{ position: 1 }, { position: 2, name: 'Blog' }] });
    const art = articleJsonLd({
      headline: 'Judul',
      description: 'D',
      url: 'https://contoh.id/blog/x',
      datePublished: new Date('2026-01-01T00:00:00Z'),
      siteUrl: 'https://contoh.id/',
      siteName: 'A',
      inLanguage: 'id',
      author: { name: 'Sari', description: 'Penulis', sameAs: ['https://example.com/sari'] },
    });
    expect(art).toMatchObject({
      '@type': 'BlogPosting',
      author: {
        '@type': 'Person',
        name: 'Sari',
        description: 'Penulis',
        url: 'https://example.com/sari',
        sameAs: ['https://example.com/sari'],
      },
      dateModified: '2026-01-01T00:00:00.000Z',
    });
  });
});

describe('IndexNow', () => {
  const siteId = '5a000000-0000-4000-8000-000000000001';
  it('kunci = id situs tanpa tanda hubung', () => {
    expect(indexNowKey(siteId)).toBe('5a000000000040008000000000000001');
  });
  it('mengirim hanya URL milik host, dengan keyLocation', async () => {
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 202 })),
    );
    const ok = await submitIndexNow({
      host: 'contoh.id',
      siteId,
      urls: ['https://contoh.id/a', 'https://lain.id/b', 'bukan url'],
      fetch: fetchSpy,
    });
    expect(ok).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe(INDEXNOW_ENDPOINT);
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      host: 'contoh.id',
      key: '5a000000000040008000000000000001',
      keyLocation: 'https://contoh.id/5a000000000040008000000000000001.txt',
      urlList: ['https://contoh.id/a'],
    });
  });
  it('tanpa URL valid / gagal jaringan → false tanpa melempar', async () => {
    const boom = vi.fn<typeof fetch>(() => Promise.reject(new Error('x')));
    expect(
      await submitIndexNow({
        host: 'contoh.id',
        siteId,
        urls: ['http://contoh.id/a'],
        fetch: boom,
      }),
    ).toBe(false);
    expect(
      await submitIndexNow({
        host: 'contoh.id',
        siteId,
        urls: ['https://contoh.id/a'],
        fetch: boom,
      }),
    ).toBe(false);
  });
});

describe('gambar OG', () => {
  it('membungkus teks dan memotong dengan elipsis', () => {
    expect(wrapText('satu dua tiga', { fontSize: 50, maxWidth: 300, maxLines: 5 })).toEqual([
      'satu dua',
      'tiga',
    ]);
    const cut = wrapText('a '.repeat(200), { fontSize: 50, maxWidth: 300, maxLines: 2 });
    expect(cut).toHaveLength(2);
    expect(cut[1]?.endsWith('…')).toBe(true);
    expect(
      wrapText('x'.repeat(30), { fontSize: 50, maxWidth: 300, maxLines: 9 }).every(
        (l) => l.length <= 10,
      ),
    ).toBe(true);
  });

  const colors = { bg: '#ffffff', text: '#111111', accent: '#1d4ed8', muted: '#555555' };
  it('SVG meng-escape judul', () => {
    const svg = ogSvg({ title: '<script>&"', siteName: 'A', host: 'contoh.id', colors });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;&amp;&quot;');
  });

  it('dirender menjadi PNG 1200×630', async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const wasmPath = createRequire(import.meta.url).resolve('@resvg/resvg-wasm/index_bg.wasm');
    const png = await renderPng(
      ogSvg({
        title: 'Memulai situs pertama Anda dengan mudah',
        siteName: 'Situs Demo A',
        eyebrow: 'Blog',
        host: 'contoh.id',
        colors,
      }),
      {
        wasm: readFileSync(wasmPath),
        font: readFileSync(join(here, '../src/og/assets/inter-bold-latin.bin')),
      },
    );
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    const view = new DataView(png.buffer, png.byteOffset);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([OG_WIDTH, OG_HEIGHT]);
  });
});

describe('productJsonLd (ADR 0034)', () => {
  const base = {
    name: 'Kaos Pantai',
    description: 'Kaos katun.',
    url: 'https://contoh.test/shop/kaos',
    images: ['https://contoh.test/media/a.webp'],
    currency: 'IDR',
    siteUrl: 'https://contoh.test/',
    siteName: 'Toko Contoh',
    inLanguage: 'id',
  };

  it('satu varian → Offer dengan harga string, SKU, dan ketersediaan', () => {
    const ld = productJsonLd({
      ...base,
      offers: [{ price: 150_000, sku: 'KAOS-L', availability: 'InStock' }],
    });
    expect(ld).toMatchObject({
      '@type': 'Product',
      sku: 'KAOS-L',
      brand: { '@type': 'Brand', name: 'Toko Contoh' },
      offers: {
        '@type': 'Offer',
        price: '150000',
        priceCurrency: 'IDR',
        availability: 'https://schema.org/InStock',
      },
    });
  });

  it('beberapa varian → AggregateOffer; semua habis → OutOfStock; tanpa varian → tanpa offers', () => {
    const ld = productJsonLd({
      ...base,
      offers: [
        { price: 120_000, availability: 'OutOfStock' },
        { price: 150_000, availability: 'OutOfStock' },
      ],
    });
    expect(ld['offers']).toMatchObject({
      '@type': 'AggregateOffer',
      lowPrice: '120000',
      highPrice: '150000',
      offerCount: 2,
      availability: 'https://schema.org/OutOfStock',
    });
    expect(ld['sku']).toBeUndefined();
    expect(productJsonLd({ ...base, offers: [] })['offers']).toBeUndefined();
  });
});
