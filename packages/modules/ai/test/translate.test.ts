import { describe, expect, it, vi } from 'vitest';

import {
  BATCH_ITEMS,
  parseTranslation,
  planBatches,
  resolveAiSetup,
  runTranslate,
  translateCost,
  translateInputSchema,
  translateRequest,
  type AiBinding,
  type QuotaStore,
  type TranslateInput,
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
const site = { id: 's', modules: { ai: true } };
const fake = (limit = '20') =>
  resolveAiSetup({ AI_PROVIDER: 'fake', APP_ENV: 'test', AI_DAILY_LIMIT: limit });

describe('translateInputSchema', () => {
  it('bahasa harus berbeda, jumlah & panjang dibatasi', () => {
    expect(
      translateInputSchema.safeParse({ task: 'translate', from: 'id', to: 'en', items: ['a'] })
        .success,
    ).toBe(true);
    expect(
      translateInputSchema.safeParse({ task: 'translate', from: 'id', to: 'id', items: ['a'] })
        .success,
    ).toBe(false);
    expect(
      translateInputSchema.safeParse({ task: 'translate', from: 'id', to: 'en', items: [] })
        .success,
    ).toBe(false);
    const big = Array.from({ length: 20 }, () => 'x'.repeat(4000));
    expect(
      translateInputSchema.safeParse({ task: 'translate', from: 'id', to: 'en', items: big })
        .success,
    ).toBe(false);
  });
});

describe('planBatches', () => {
  it('melewati teks kosong, membatasi jumlah & panjang per kelompok', () => {
    expect(planBatches(['a', ' ', 'b'])).toEqual([[0, 2]]);
    expect(planBatches(Array.from({ length: BATCH_ITEMS + 1 }, () => 'x'))).toHaveLength(2);
    expect(planBatches(['x'.repeat(2000), 'y'.repeat(2000), 'z'])).toEqual([[0], [1, 2]]);
    expect(translateCost(['', '  '])).toBe(0);
  });
});

describe('translateRequest / parseTranslation', () => {
  it('kunci t0..tn, bahan ditandai, bahasa disebut', () => {
    const r = translateRequest('id', 'en', ['Halo', 'Pesan']);
    expect(r.json?.schema.required).toEqual(['t0', 't1']);
    expect(r.messages[0]?.content).toContain('English');
    expect(r.messages[1]?.content).toContain('"t1":"Pesan"');
  });
  it('kunci hilang/kosong → null', () => {
    expect(parseTranslation(2, '{"t0":"Hi","t1":"Order"}')).toEqual(['Hi', 'Order']);
    expect(parseTranslation(2, '{"t0":"Hi"}')).toBeNull();
    expect(parseTranslation(1, '{"t0":" "}')).toBeNull();
  });
});

describe('runTranslate', () => {
  it('urutan & spasi tepi dipertahankan, teks kosong tidak dikirim', async () => {
    const run = vi.fn<AiBinding['run']>((_m, inputs) => {
      const body = JSON.stringify(inputs.messages);
      const n = (body.match(/\\"t\d+\\"/g) ?? []).length;
      const obj = Object.fromEntries(
        Array.from({ length: n }, (_, i) => [`t${String(i)}`, `EN${String(i)}`]),
      );
      return Promise.resolve({ response: JSON.stringify(obj) });
    });
    const setup = resolveAiSetup({ AI: { run }, AI_GATEWAY_ID: 'gw', AI_DAILY_LIMIT: '5' });
    const r = await runTranslate(
      { setup, store: store(), site },
      { task: 'translate', from: 'id', to: 'en', items: ['Halo ', '', ' dunia'] },
    );
    expect(r).toMatchObject({
      ok: true,
      result: { items: ['EN0 ', '', ' EN1'] },
      quota: { used: 1 },
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('kuota kurang untuk seluruh dokumen → ditolak sebelum memanggil AI', async () => {
    const items = Array.from({ length: BATCH_ITEMS * 3 }, () => 'teks');
    const r = await runTranslate(
      { setup: fake('2'), store: store(), site },
      { task: 'translate', from: 'id', to: 'en', items },
    );
    expect(r).toMatchObject({ ok: false, reason: 'quota_exceeded', quota: { used: 0 } });
  });

  it('modul mati / layanan mati', async () => {
    const input: TranslateInput = { task: 'translate', from: 'id', to: 'en', items: ['a'] };
    expect(
      await runTranslate({ setup: fake(), store: store(), site: { id: 'x', modules: {} } }, input),
    ).toEqual({ ok: false, reason: 'module_off' });
    expect(await runTranslate({ setup: resolveAiSetup({}), store: store(), site }, input)).toEqual({
      ok: false,
      reason: 'not_configured',
    });
  });

  it('penyedia palsu: setiap teks diganti', async () => {
    const r = await runTranslate(
      { setup: fake(), store: store(), site },
      { task: 'translate', from: 'id', to: 'en', items: ['Halo', 'Pesan'] },
    );
    expect(r.ok && r.result.items).toEqual(['[AI tes:translate] t0', '[AI tes:translate] t1']);
  });
});
