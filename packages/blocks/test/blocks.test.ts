import { describe, expect, it } from 'vitest';

import {
  BLOCK_TYPES,
  BLOCK_VERSIONS,
  blockDataSchemas,
  collectMediaIds,
  embedSrc,
  faqJsonLd,
  hrefSchema,
  paragraphs,
  parseBlock,
  parseBlocks,
  focalClass,
  resolveImage,
  serializeJsonLd,
} from '../src';
import { DEMO_BLOCKS } from '../src/demo';

const MEDIA = '0b7e4a52-8f3c-4d1e-9a6b-2c5d7e8f9a01';

describe('kontrak blok', () => {
  it('13 blok inti Fase 1, semua punya schema & versi', () => {
    expect([...BLOCK_TYPES].sort()).toEqual(
      [
        'hero',
        'rich_text',
        'image',
        'gallery',
        'features',
        'cta',
        'testimonials',
        'faq',
        'contact_form',
        'post_list',
        'stats',
        'logo_cloud',
        'embed',
      ].sort(),
    );
    for (const type of BLOCK_TYPES) {
      expect(blockDataSchemas[type]).toBeDefined();
      expect(BLOCK_VERSIONS[type]).toBeGreaterThanOrEqual(1);
    }
  });

  it('data demo (id & en) valid dan mencakup semua tipe blok', () => {
    for (const locale of ['id', 'en'] as const) {
      const { blocks, issues } = parseBlocks(DEMO_BLOCKS[locale]);
      expect(issues).toEqual([]);
      expect(new Set(blocks.map((b) => b.type))).toEqual(new Set(BLOCK_TYPES));
    }
  });

  it('mengisi nilai default', () => {
    const block = parseBlock({ id: 'h1', type: 'hero', v: 1, data: { heading: 'Halo' } });
    expect(block).toEqual({
      id: 'h1',
      type: 'hero',
      v: 1,
      data: { heading: 'Halo', actions: [], align: 'start' },
    });
  });

  it('menolak field tak dikenal, tipe tak dikenal, versi tak didukung', () => {
    expect(() =>
      parseBlock({ id: 'a', type: 'hero', v: 1, data: { heading: 'x', html: '<b>' } }),
    ).toThrow();
    expect(() => parseBlock({ id: 'a', type: 'marquee', v: 1, data: {} })).toThrow(/tidak dikenal/);
    expect(() => parseBlock({ id: 'a', type: 'hero', v: 2, data: { heading: 'x' } })).toThrow(
      /Versi/,
    );
    expect(() => parseBlock({ id: 'a b', type: 'hero', v: 1, data: { heading: 'x' } })).toThrow();
  });

  it('parseBlocks melewati blok rusak & ID ganda tanpa menggagalkan halaman', () => {
    const { blocks, issues } = parseBlocks([
      { id: 'a', type: 'hero', v: 1, data: { heading: 'OK' } },
      { id: 'b', type: 'hero', v: 1, data: {} },
      { id: 'a', type: 'cta', v: 1, data: { heading: 'x', action: { label: 'y', href: '/' } } },
      'sampah',
    ]);
    expect(blocks.map((b) => b.id)).toEqual(['a']);
    expect(issues.map((i) => i.index)).toEqual([1, 2, 3]);
    expect(issues[0]).toMatchObject({ id: 'b', type: 'hero' });
    expect(parseBlocks({}).issues).toHaveLength(1);
  });
});

describe('tautan aman', () => {
  it.each([
    '/',
    '/tentang-kami?x=1#a',
    '#kontak',
    'https://contoh.com/a',
    'http://contoh.com',
    'mailto:halo@contoh.com',
    'tel:+62 812-3456',
  ])('menerima %s', (href) => {
    expect(hrefSchema.safeParse(href).success).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<b>',
    '//evil.com',
    '/\\evil.com',
    'ftp://contoh.com',
    'tentang',
    '',
    '/a b',
  ])('menolak %s', (href) => {
    expect(hrefSchema.safeParse(href).success).toBe(false);
  });
});

describe('embed', () => {
  it('URL iframe dibangun dari ID, bukan dari input mentah', () => {
    const yt = blockDataSchemas.embed.parse({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      title: 'Video',
    });
    expect(embedSrc(yt)).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    const maps = blockDataSchemas.embed.parse({
      provider: 'google_maps',
      query: 'Monas, Jakarta & "x"',
      title: 'Peta',
    });
    expect(embedSrc(maps)).toBe(
      'https://www.google.com/maps?output=embed&q=Monas%2C%20Jakarta%20%26%20%22x%22',
    );
  });

  it('menolak penyedia lain dan ID berbahaya', () => {
    const bad = [
      { provider: 'iframe', url: 'https://evil.com', title: 'x' },
      { provider: 'youtube', videoId: '"><script>', title: 'x' },
      { provider: 'vimeo', videoId: '12/../x', title: 'x' },
    ];
    for (const data of bad) expect(blockDataSchemas.embed.safeParse(data).success).toBe(false);
  });
});

describe('media & JSON-LD', () => {
  it('collectMediaIds tanpa duplikat; resolveImage memakai alt override', () => {
    const { blocks } = parseBlocks([
      { id: 'a', type: 'image', v: 1, data: { image: { mediaId: MEDIA } } },
      { id: 'b', type: 'gallery', v: 1, data: { images: [{ mediaId: MEDIA, alt: 'Ganti' }] } },
    ]);
    expect(collectMediaIds(blocks)).toEqual([MEDIA]);
    const ctx = {
      media: new Map([[MEDIA, { url: '/m.jpg', width: 10, height: 5, alt: 'Bawaan' }]]),
      posts: new Map(),
    };
    expect(resolveImage({ mediaId: MEDIA }, ctx)).toEqual({
      src: '/m.jpg',
      alt: 'Bawaan',
      width: 10,
      height: 5,
    });
    expect(resolveImage({ mediaId: MEDIA, alt: 'Ganti' }, ctx)?.alt).toBe('Ganti');
    expect(resolveImage({ mediaId: crypto.randomUUID() }, ctx)).toBeUndefined();
  });

  it('resolveImage: srcset diteruskan, titik fokus jadi kelas (kelipatan 10)', () => {
    const ctx = {
      media: new Map([
        [
          MEDIA,
          {
            url: '/m.jpg',
            alt: '',
            srcset: '/480.webp 480w, /m.jpg 1200w',
            focalX: 23,
            focalY: 86,
          },
        ],
      ]),
      posts: new Map(),
    };
    expect(resolveImage({ mediaId: MEDIA }, ctx)).toMatchObject({
      srcset: '/480.webp 480w, /m.jpg 1200w',
      focalClass: 'fx-20 fy-90',
    });
    expect(focalClass(50, 50)).toBeUndefined();
    expect(focalClass(54, 46)).toBeUndefined();
    expect(focalClass()).toBeUndefined();
    expect(focalClass(0, 100)).toBe('fx-0 fy-100');
    expect(focalClass(-5, 140)).toBe('fx-0 fy-100');
  });

  it('satu FAQPage untuk semua blok faq; serialisasi aman untuk <script>', () => {
    const { blocks } = parseBlocks([
      { id: 'a', type: 'faq', v: 1, data: { items: [{ question: 'Q1?', answer: 'A1' }] } },
      {
        id: 'b',
        type: 'faq',
        v: 1,
        data: { items: [{ question: 'Q2?', answer: '</script><script>alert(1)</script>' }] },
      },
    ]);
    const ld = faqJsonLd(blocks);
    expect(ld).toMatchObject({ '@type': 'FAQPage' });
    expect((ld?.['mainEntity'] as unknown[]).length).toBe(2);
    const json = serializeJsonLd(ld);
    expect(json).not.toContain('<');
    expect(JSON.parse(json)).toEqual(ld);
    expect(faqJsonLd([])).toBeUndefined();
  });

  it('paragraphs memecah di baris kosong', () => {
    expect(paragraphs('a\nb\n\n  c  \n\n\n')).toEqual(['a\nb', 'c']);
  });
});
