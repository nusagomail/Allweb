import { describe, expect, it, vi } from 'vitest';

import {
  blocksText,
  chunkText,
  CHUNK_CHARS,
  docText,
  EMBEDDING_MODEL,
  fakeEmbedder,
  indexContent,
  indexJobSchema,
  MAX_CHUNKS,
  MAX_QUEUE_DELAY_SECONDS,
  queueDelaySeconds,
  vectorId,
  workersAiEmbedder,
  type IndexVector,
  type VectorStore,
} from '../src';

const SITE = '11111111-1111-4111-8111-111111111111';
const job = { siteId: SITE, kind: 'post' as const, id: 'abc' };

const memoryStore = () => {
  const vectors = new Map<string, IndexVector>();
  const store: VectorStore = {
    upsert: (list) => {
      for (const v of list) vectors.set(v.id, v);
      return Promise.resolve();
    },
    deleteByIds: (ids) => {
      for (const id of ids) vectors.delete(id);
      return Promise.resolve();
    },
  };
  return { vectors, store };
};

describe('indexJobSchema', () => {
  it('menerima pesan valid dan menolak yang aneh', () => {
    expect(indexJobSchema.safeParse(job).success).toBe(true);
    expect(indexJobSchema.safeParse({ ...job, siteId: 'bukan-uuid' }).success).toBe(false);
    expect(indexJobSchema.safeParse({ ...job, kind: 'media' }).success).toBe(false);
    expect(indexJobSchema.safeParse({ ...job, id: 'a:b' }).success).toBe(false);
  });
});

describe('vectorId', () => {
  it('stabil dan muat batas 64 byte Vectorize', () => {
    const id = vectorId('page', crypto.randomUUID(), 'en', MAX_CHUNKS - 1);
    expect(id).toMatch(/^p:[0-9a-f-]{36}:en:23$/);
    expect(id.length).toBeLessThanOrEqual(64);
    expect(vectorId('post', 'x', 'id', 0)).toBe('a:x:id:0');
  });
});

describe('chunkText', () => {
  it('teks pendek jadi satu potongan yang rapi', () => {
    expect(chunkText('  Halo\n\ndunia.  Apa kabar?  ')).toEqual(['Halo dunia. Apa kabar?']);
    expect(chunkText('   ')).toEqual([]);
  });

  it('memotong di batas kalimat dan tidak melebihi ukuran', () => {
    const sentence = 'Kalimat ini panjangnya kira-kira lima puluh karakter. ';
    const chunks = chunkText(sentence.repeat(60));
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(CHUNK_CHARS);
      expect(c.endsWith('.')).toBe(true);
    }
  });

  it('kalimat sangat panjang dipotong paksa; jumlah potongan dibatasi', () => {
    expect(chunkText('a'.repeat(2500), 1000).map((c) => c.length)).toEqual([1000, 1000, 500]);
    expect(chunkText('b'.repeat(CHUNK_CHARS * (MAX_CHUNKS + 5)))).toHaveLength(MAX_CHUNKS);
  });
});

describe('ekstraksi teks', () => {
  const doc = {
    type: 'doc',
    content: [
      { type: 'heading', content: [{ type: 'text', text: 'Judul' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Satu ' },
          { type: 'text', text: 'tebal', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' dua.' },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }],
          },
        ],
      },
    ],
  };

  it('docText: satu baris per paragraf, tanda format tidak memecah kata', () => {
    expect(docText(doc)).toBe('Judul\nSatu tebal dua.\nA');
    expect(docText(null)).toBe('');
  });

  it('blocksText: hanya isian teks (URL & pilihan tidak ikut)', () => {
    const text = blocksText([
      {
        type: 'hero',
        data: {
          heading: 'Selamat datang',
          subheading: 'Kami membantu Anda',
          align: 'center',
          actions: [{ label: 'Hubungi', href: 'https://contoh.id/kontak' }],
        },
      },
      { type: 'rich_text', data: { doc } },
    ]);
    expect(text).toContain('Selamat datang');
    expect(text).toContain('Kami membantu Anda');
    expect(text).toContain('Hubungi');
    expect(text).toContain('Judul');
    expect(text).not.toContain('https://');
    expect(text).not.toContain('center');
  });
});

describe('indexContent', () => {
  const docs: Record<string, { title: string; path: string; text: string } | null> = {
    id: { title: 'Halo', path: '/blog/halo', text: 'Isi artikel. '.repeat(200) },
    en: null,
  };

  it('upsert per bahasa dengan namespace situs; bahasa yang tidak tampil dibersihkan', async () => {
    const { vectors, store } = memoryStore();
    // Sisa lama di bahasa en (mis. terjemahan sebelumnya) harus terhapus.
    await store.upsert([
      {
        id: vectorId('post', 'abc', 'en', 0),
        values: [1],
        namespace: SITE,
        metadata: {
          siteId: SITE,
          kind: 'post',
          id: 'abc',
          locale: 'en',
          path: '/en/blog/halo',
          title: 'Old',
          text: 'old',
          part: 0,
        },
      },
    ]);
    const embedder = fakeEmbedder();
    const embed = vi.spyOn(embedder, 'embed');
    const out = await indexContent({
      job,
      locales: ['id', 'en'],
      load: (l) => Promise.resolve(docs[l] ?? null),
      embedder,
      store,
    });
    expect(out.chunks['en']).toBe(0);
    expect(out.chunks['id']).toBeGreaterThan(1);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(embed.mock.calls[0]?.[0][0]?.startsWith('Halo\n')).toBe(true);
    expect([...vectors.keys()].every((k) => k.startsWith('a:abc:id:'))).toBe(true);
    const first = vectors.get('a:abc:id:0');
    expect(first?.namespace).toBe(SITE);
    expect(first?.metadata).toMatchObject({ siteId: SITE, locale: 'id', path: '/blog/halo' });
  });

  it('konten yang makin pendek menghapus potongan lebih', async () => {
    const { vectors, store } = memoryStore();
    const run = (text: string) =>
      indexContent({
        job,
        locales: ['id'],
        load: () => Promise.resolve({ title: 'T', path: '/blog/t', text }),
        embedder: fakeEmbedder(),
        store,
      });
    await run('Kalimat panjang sekali. '.repeat(300));
    expect(vectors.size).toBeGreaterThan(3);
    await run('Pendek.');
    expect([...vectors.keys()]).toEqual(['a:abc:id:0']);
  });
});

describe('workersAiEmbedder', () => {
  it('memanggil bge-m3 lewat gateway dan memeriksa bentuk jawaban', async () => {
    const run = vi.fn().mockResolvedValue({
      shape: [2, 3],
      data: [
        [1, 2, 3],
        [4, 5, 6],
      ],
    });
    const e = workersAiEmbedder({ run }, 'gw');
    await expect(e.embed(['a', 'b'], { siteId: SITE })).resolves.toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(run).toHaveBeenCalledWith(
      EMBEDDING_MODEL,
      { text: ['a', 'b'] },
      { gateway: { id: 'gw', metadata: { siteId: SITE, feature: 'index' } } },
    );
    run.mockResolvedValue({ data: [[1]] });
    await expect(e.embed(['a', 'b'], { siteId: SITE })).rejects.toThrow();
  });
});

describe('queueDelaySeconds', () => {
  it('sedikit setelah jadwal, maksimal 12 jam', () => {
    const now = new Date('2026-12-05T00:00:00Z');
    expect(queueDelaySeconds(new Date('2026-12-05T00:01:00Z'), now)).toBe(65);
    expect(queueDelaySeconds(new Date('2026-12-01T00:00:00Z'), now)).toBe(0);
    expect(queueDelaySeconds(new Date('2026-12-09T00:00:00Z'), now)).toBe(MAX_QUEUE_DELAY_SECONDS);
  });
});
