import { describe, expect, it } from 'vitest';

import { llmsLine, llmsTxt, LLMS_NOTE_MAX } from '../src';

describe('llms.txt', () => {
  it('format llmstxt.org: H1, ringkasan, detail, bagian, Optional', () => {
    const txt = llmsTxt({
      title: 'Situs Demo A',
      summary: 'Contoh situs.',
      details: ['Alamat: Jakarta', ''],
      sections: [
        {
          title: 'Halaman',
          links: [
            { title: 'Beranda', url: 'https://a.test/', note: 'Halaman utama.' },
            { title: 'Tentang', url: 'https://a.test/tentang', note: null },
          ],
        },
        { title: 'Kosong', links: [] },
      ],
      optional: [{ title: 'Sitemap', url: 'https://a.test/sitemap-id.xml' }],
    });
    expect(txt).toBe(
      [
        '# Situs Demo A',
        '',
        '> Contoh situs.',
        '',
        '- Alamat: Jakarta',
        '',
        '## Halaman',
        '',
        '- [Beranda](https://a.test/): Halaman utama.',
        '- [Tentang](https://a.test/tentang)',
        '',
        '## Optional',
        '',
        '- [Sitemap](https://a.test/sitemap-id.xml)',
        '',
      ].join('\n'),
    );
  });

  it('isi dari pengguna tidak bisa merusak struktur Markdown', () => {
    const txt = llmsTxt({
      title: 'A\n# palsu',
      summary: 'baris 1\n\n## sisipan',
      sections: [
        {
          title: 'X',
          links: [{ title: 'Judul [x](y)', url: 'https://a.test/a b(c)', note: 'n\n- item' }],
        },
      ],
    });
    expect(txt.split('\n').filter((l) => l.startsWith('#'))).toEqual(['# A # palsu', '## X']);
    expect(txt).toContain('> baris 1 ## sisipan');
    expect(txt).toContain('- [Judul \\[x\\](y)](https://a.test/a%20b%28c%29): n - item');
  });

  it('keterangan panjang dipotong dengan elipsis', () => {
    const line = llmsLine('a'.repeat(500), LLMS_NOTE_MAX);
    expect(line).toHaveLength(LLMS_NOTE_MAX);
    expect(line.endsWith('…')).toBe(true);
  });
});
