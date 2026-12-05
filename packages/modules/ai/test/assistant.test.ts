import { describe, expect, it, vi } from 'vitest';

import {
  altRequest,
  assistInputSchema,
  assistRequest,
  clip,
  LIMITS,
  parseAlt,
  parseAssist,
  parseJsonObject,
  resolveAiSetup,
  runAlt,
  runAssist,
  toApiMessages,
  workersAiProvider,
  type AiBinding,
  type QuotaStore,
} from '../src';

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
const site = { id: 's1', modules: { ai: true } };
const fake = resolveAiSetup({ AI_PROVIDER: 'fake', APP_ENV: 'test', AI_DAILY_LIMIT: '10' });
const png = { mimeType: 'image/png' as const, data: new Uint8Array([1, 2, 3]) };

describe('clip', () => {
  it('buang kutip/markdown, potong di batas kata', () => {
    expect(clip('  "**Halo**  dunia" ', 50)).toBe('Halo dunia');
    const out = clip('satu dua tiga empat lima enam', 15);
    expect(out.length).toBeLessThanOrEqual(15);
    expect(out).toBe('satu dua tiga');
  });
});

describe('assistInputSchema', () => {
  it('menerima tugas dikenal saja', () => {
    expect(assistInputSchema.safeParse({ task: 'seo', locale: 'id', title: 'A' }).success).toBe(
      true,
    );
    expect(assistInputSchema.safeParse({ task: 'hapus', locale: 'id' }).success).toBe(false);
    expect(assistInputSchema.safeParse({ task: 'seo', locale: 'fr' }).success).toBe(false);
    expect(assistInputSchema.safeParse({ task: 'seo', locale: 'id', extra: 1 }).success).toBe(
      false,
    );
  });
});

describe('assistRequest', () => {
  it('bahasa sesuai locale, sumber dipotong, bahan ditandai', () => {
    const r = assistRequest({
      task: 'summarize',
      locale: 'en',
      title: 'T',
      text: 'x'.repeat(50_000),
    });
    expect(r.messages[0]?.content).toContain('English');
    expect(r.messages[1]?.content).toContain('<konten>');
    expect(r.messages[1]?.content.length).toBeLessThan(8200);
  });
  it('SEO meminta JSON', () => {
    const r = assistRequest({ task: 'seo', locale: 'id', title: 'T', text: '' });
    expect(r.json?.schema.required).toEqual(['title', 'description']);
  });
});

describe('parseAssist', () => {
  it('SEO dari JSON (juga dalam ```json), dipotong ke batas', () => {
    const input = { task: 'seo', locale: 'id', title: '', text: '' } as const;
    const r = parseAssist(
      input,
      '```json\n{"title":"' + 'Judul '.repeat(20) + '","description":"Desk"}\n```',
    );
    expect(r).toMatchObject({ task: 'seo', seoDescription: 'Desk' });
    expect(r?.task === 'seo' && r.seoTitle.length).toBeLessThanOrEqual(LIMITS.seoTitle);
    expect(parseAssist(input, 'bukan json')).toBeNull();
    expect(parseAssist(input, '{"title":"A"}')).toBeNull();
  });
  it('draf: paragraf dipisah, markdown dibuang, dibatasi jumlahnya', () => {
    const input = { task: 'draft', locale: 'id', title: '', notes: '' } as const;
    const text = '# Judul\nPara satu.\n\n- Para dua.\n\n' + 'Lagi.\n\n'.repeat(20);
    const r = parseAssist(input, text);
    expect(r?.task === 'draft' && r.paragraphs[0]).toBe('Judul Para satu.');
    expect(r?.task === 'draft' && r.paragraphs[1]).toBe('Para dua.');
    expect(r?.task === 'draft' && r.paragraphs.length).toBe(LIMITS.paragraphs);
  });
  it('JSON rusak/array ditolak', () => {
    expect(parseJsonObject('[1]')).toBeNull();
    expect(parseJsonObject('{rusak')).toBeNull();
  });
});

describe('runAssist / runAlt', () => {
  it('ringkasan lewat penyedia palsu, tanpa bahan ditolak', async () => {
    const ok = await runAssist(
      { setup: fake, store: store(), site },
      { task: 'summarize', locale: 'id', title: 'Roti', text: 'Roti enak' },
    );
    expect(ok).toMatchObject({ ok: true, result: { task: 'summarize' } });
    const empty = await runAssist(
      { setup: fake, store: store(), site },
      { task: 'seo', locale: 'id', title: ' ', text: '' },
    );
    expect(empty).toEqual({ ok: false, reason: 'invalid' });
  });

  it('modul mati tetap ditolak', async () => {
    const r = await runAssist(
      { setup: fake, store: store(), site: { id: 'x', modules: {} } },
      { task: 'seo', locale: 'id', title: 'A', text: '' },
    );
    expect(r).toEqual({ ok: false, reason: 'module_off' });
  });

  it('alt semua bahasa sekaligus; gambar terlalu besar ditolak', async () => {
    const r = await runAlt({ setup: fake, store: store(), site }, ['id', 'en'], png, 'kue.png');
    expect(r.ok && r.result).toEqual({
      id: '[AI tes:assistant:gambar] id',
      en: '[AI tes:assistant:gambar] en',
    });
    const big = { mimeType: 'image/png' as const, data: new Uint8Array(2_000_000) };
    expect(await runAlt({ setup: fake, store: store(), site }, ['id'], big)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseAlt(['id'], '{"en":"x"}')).toBeNull();
  });

  it('gambar → model penglihatan, data URI di pesan pengguna, format JSON', async () => {
    const run = vi.fn<AiBinding['run']>(() => Promise.resolve({ response: '{"id":"Kue"}' }));
    const req = altRequest(['id'], png);
    await workersAiProvider({ run }, 'gw').generate(req, { siteId: 's', feature: 'assistant' });
    const [model, inputs] = run.mock.calls[0] ?? [];
    expect(model).toBe('@cf/google/gemma-4-26b-a4b-it');
    expect(JSON.stringify(inputs?.messages)).toContain('data:image/png;base64,AQID');
    expect(inputs?.response_format).toMatchObject({ type: 'json_schema' });
    expect(toApiMessages({ messages: [{ role: 'user', content: 'a' }] })).toEqual([
      { role: 'user', content: 'a' },
    ]);
  });
});
