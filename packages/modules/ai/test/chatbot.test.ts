import { describe, expect, it, vi } from 'vitest';

import {
  chatInputSchema,
  chatSources,
  CHAT_MIN_SCORE,
  fakeEmbedder,
  resolveAiSetup,
  runChat,
  staticRetriever,
  vectorRetriever,
  type ChatPassage,
  type QuotaStore,
  type VectorQueryIndex,
} from '../src';

const SITE = '33333333-3333-4333-8333-333333333333';
const site = { id: SITE, name: 'Toko Roti', modules: { ai: true } };
const store = (): QuotaStore => {
  const data = new Map<string, string>();
  return {
    get: (k) => Promise.resolve(data.get(k) ?? null),
    put: (k, v) => {
      data.set(k, v);
      return Promise.resolve();
    },
  };
};
const fake = (limit = '20') =>
  resolveAiSetup({ AI_PROVIDER: 'fake', APP_ENV: 'test', AI_DAILY_LIMIT: limit });
const passage = (path: string, score: number, title = 'Tentang'): ChatPassage => ({
  title,
  path,
  text: 'Kami buka setiap hari pukul 07.00.',
  score,
});

describe('chatInputSchema', () => {
  it('pertanyaan dirapikan, dibatasi panjang, bahasa harus dikenal', () => {
    expect(chatInputSchema.parse({ question: '  Jam buka?  ', locale: 'id' }).question).toBe(
      'Jam buka?',
    );
    expect(chatInputSchema.safeParse({ question: 'x', locale: 'id' }).success).toBe(false);
    expect(chatInputSchema.safeParse({ question: 'a'.repeat(501), locale: 'id' }).success).toBe(
      false,
    );
    expect(chatInputSchema.safeParse({ question: 'Halo', locale: 'fr' }).success).toBe(false);
  });
});

describe('runChat', () => {
  it('menjawab dari konteks dan menyertakan sumber unik', async () => {
    const s = store();
    const r = await runChat({
      setup: fake(),
      store: s,
      site,
      retriever: staticRetriever([
        passage('/tentang', 0.8),
        passage('/tentang', 0.7),
        passage('/blog/roti', 0.6, 'Roti'),
      ]),
      input: { question: 'Jam berapa buka?', locale: 'id' },
    });
    if (!r.ok) throw new Error('harus berhasil');
    expect(r.answer).toContain('[AI tes:chatbot]');
    expect(r.sources).toEqual([
      { title: 'Tentang', path: '/tentang' },
      { title: 'Roti', path: '/blog/roti' },
    ]);
  });

  it('tanpa konten relevan: jawaban "tidak menemukan" tanpa memanggil model & tanpa kuota', async () => {
    const setup = fake();
    if (!setup.provider) throw new Error('penyedia palsu');
    const generate = vi.spyOn(setup.provider, 'generate');
    const s = store();
    const r = await runChat({
      setup,
      store: s,
      site,
      retriever: staticRetriever([passage('/x', CHAT_MIN_SCORE - 0.1)]),
      input: { question: 'Siapa presiden?', locale: 'en' },
    });
    expect(r).toMatchObject({ ok: true, sources: [] });
    expect(r.ok && r.answer).toContain("couldn't find");
    expect(generate).not.toHaveBeenCalled();
  });

  it('mati / tidak valid / kuota habis', async () => {
    const base = { store: store(), retriever: staticRetriever([passage('/', 0.9)]) };
    const q = { question: 'Halo semua', locale: 'id' };
    expect(await runChat({ ...base, setup: resolveAiSetup({}), site, input: q })).toEqual({
      ok: false,
      reason: 'not_configured',
    });
    expect(await runChat({ ...base, setup: fake(), site, retriever: null, input: q })).toEqual({
      ok: false,
      reason: 'not_configured',
    });
    expect(
      await runChat({ ...base, setup: fake(), site: { ...site, modules: {} }, input: q }),
    ).toEqual({ ok: false, reason: 'module_off' });
    expect(await runChat({ ...base, setup: fake(), site, input: { question: '' } })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const one = fake('1');
    expect((await runChat({ ...base, setup: one, site, input: q })).ok).toBe(true);
    expect(await runChat({ ...base, setup: one, site, input: q })).toEqual({
      ok: false,
      reason: 'quota_exceeded',
    });
  });

  it('pencarian gagal → failed (bukan galat)', async () => {
    const r = await runChat({
      setup: fake(),
      store: store(),
      site,
      retriever: { retrieve: () => Promise.reject(new Error('down')) },
      input: { question: 'Halo semua', locale: 'id' },
    });
    expect(r).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('vectorRetriever', () => {
  it('kueri memakai namespace situs + filter bahasa; metadata situs lain dibuang', async () => {
    const query = vi.fn<VectorQueryIndex['query']>().mockResolvedValue({
      matches: [
        {
          id: 'p:1:id:0',
          score: 0.9,
          metadata: { siteId: SITE, path: '/a', title: 'A', text: 'teks a' },
        },
        {
          id: 'p:2:id:0',
          score: 0.8,
          metadata: { siteId: 'situs-lain', path: '/b', title: 'B', text: 'teks b' },
        },
        { id: 'p:3:id:0', score: 0.7, metadata: { siteId: SITE } },
      ],
    });
    const r = vectorRetriever(fakeEmbedder(), { query });
    expect(await r.retrieve(SITE, 'tanya', 'id')).toEqual([
      { title: 'A', path: '/a', text: 'teks a', score: 0.9 },
    ]);
    expect(query.mock.calls[0]?.[1]).toEqual({
      topK: 5,
      namespace: SITE,
      filter: { locale: 'id' },
      returnMetadata: 'all',
    });
  });
});

describe('chatSources', () => {
  it('maksimal 3 halaman', () => {
    const list = ['/a', '/b', '/c', '/d'].map((p, i) => passage(p, 0.9 - i / 10));
    expect(chatSources(list).map((s) => s.path)).toEqual(['/a', '/b', '/c']);
  });
});
