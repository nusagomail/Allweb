import { describe, expect, it, vi } from 'vitest';

import {
  addUsage,
  extractText,
  MAX_OUTPUT_TOKENS,
  MAX_PROMPT_CHARS,
  quotaKey,
  readQuota,
  resolveAiSetup,
  runAi,
  workersAiProvider,
  type AiBinding,
  type QuotaStore,
} from '../src';

const memoryStore = (): QuotaStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => Promise.resolve(data.get(k) ?? null),
    put: (k, v) => {
      data.set(k, v);
      return Promise.resolve();
    },
  };
};

const binding = (output: unknown = { response: ' Halo ' }) => {
  const run = vi.fn<AiBinding['run']>(() => Promise.resolve(output));
  return { run };
};

const site = { id: 'site-a', modules: { ai: true } };
const ask = { messages: [{ role: 'user' as const, content: 'Halo?' }] };
const now = new Date('2026-12-05T23:59:00Z');

describe('resolveAiSetup', () => {
  it('mati tanpa gateway, tanpa binding, atau kuota 0', () => {
    expect(resolveAiSetup({ AI: binding(), AI_DAILY_LIMIT: '50' }).provider).toBeNull();
    expect(resolveAiSetup({ AI_GATEWAY_ID: 'g', AI_DAILY_LIMIT: '50' }).provider).toBeNull();
    expect(
      resolveAiSetup({ AI: binding(), AI_GATEWAY_ID: 'g', AI_DAILY_LIMIT: '0' }).provider,
    ).toBeNull();
    expect(resolveAiSetup({ AI: {}, AI_GATEWAY_ID: 'g', AI_DAILY_LIMIT: '5' }).provider).toBeNull();
  });

  it('Workers AI bila binding + gateway + kuota ada; kuota tak valid → 0', () => {
    const s = resolveAiSetup({
      AI: binding(),
      AI_GATEWAY_ID: ' allweb-staging ',
      AI_DAILY_LIMIT: '50',
    });
    expect(s.provider?.name).toBe('workers-ai');
    expect(s.gatewayId).toBe('allweb-staging');
    expect(s.dailyLimit).toBe(50);
    expect(resolveAiSetup({ AI_DAILY_LIMIT: 'banyak' }).dailyLimit).toBe(0);
    expect(resolveAiSetup({ AI_DAILY_LIMIT: '999999' }).dailyLimit).toBe(0);
  });

  it('penyedia palsu hanya saat APP_ENV=test', () => {
    expect(
      resolveAiSetup({ AI_PROVIDER: 'fake', APP_ENV: 'test', AI_DAILY_LIMIT: '3' }).provider?.name,
    ).toBe('fake');
    expect(
      resolveAiSetup({ AI_PROVIDER: 'fake', APP_ENV: 'staging', AI_DAILY_LIMIT: '3' }).provider,
    ).toBeNull();
  });
});

describe('workersAiProvider', () => {
  it('selalu lewat gateway dengan label situs & fitur, token jawaban dibatasi', async () => {
    const b = binding();
    const r = await workersAiProvider(b, 'gw').generate(
      { ...ask, maxTokens: 99999 },
      { siteId: 's', feature: 'test' },
    );
    expect(r.text).toBe('Halo');
    const [model, inputs, options] = b.run.mock.calls[0] ?? [];
    expect(model).toBe('@cf/zai-org/glm-4.7-flash');
    expect(inputs?.max_tokens).toBe(MAX_OUTPUT_TOKENS);
    expect(inputs?.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(inputs?.response_format).toBeUndefined();
    expect(options?.gateway).toEqual({ id: 'gw', metadata: { siteId: 's', feature: 'test' } });
  });

  it('membaca respons gaya OpenAI; bentuk asing → galat', async () => {
    expect(extractText({ choices: [{ message: { content: 'Hai' } }] })).toBe('Hai');
    expect(extractText({ foo: 1 })).toBeNull();
    expect(extractText(null)).toBeNull();
    await expect(
      workersAiProvider(binding({}), 'gw').generate(ask, { siteId: 's', feature: 'test' }),
    ).rejects.toThrow();
  });
});

describe('kuota', () => {
  it('menghitung per situs per hari UTC', async () => {
    const store = memoryStore();
    await addUsage(store, 'a', 2, now);
    await addUsage(store, 'a', 2, now);
    expect(await readQuota(store, 'a', 2, now)).toEqual({ used: 2, limit: 2, remaining: 0 });
    expect((await readQuota(store, 'b', 2, now)).used).toBe(0);
    expect((await readQuota(store, 'a', 2, new Date('2026-12-06T00:00:01Z'))).used).toBe(0);
    expect(quotaKey('a', now)).toBe('ai:usage:a:2026-12-05');
  });
});

describe('runAi', () => {
  const setup = (limit = 2) =>
    resolveAiSetup({ AI: binding(), AI_GATEWAY_ID: 'gw', AI_DAILY_LIMIT: String(limit) });

  it('menolak bila layanan mati atau modul situs mati, tanpa memakai kuota', async () => {
    const store = memoryStore();
    expect(
      await runAi({ setup: resolveAiSetup({}), store, site, feature: 'test', request: ask }),
    ).toEqual({ ok: false, reason: 'not_configured' });
    const off = await runAi({
      setup: setup(),
      store,
      site: { id: 'x', modules: {} },
      feature: 'test',
      request: ask,
    });
    expect(off).toEqual({ ok: false, reason: 'module_off' });
    expect(store.data.size).toBe(0);
  });

  it('menolak teks kosong / terlalu panjang', async () => {
    const store = memoryStore();
    const empty = { messages: [{ role: 'user' as const, content: '  ' }] };
    const long = {
      messages: [{ role: 'user' as const, content: 'a'.repeat(MAX_PROMPT_CHARS + 1) }],
    };
    expect((await runAi({ setup: setup(), store, site, feature: 'test', request: empty })).ok).toBe(
      false,
    );
    const r = await runAi({ setup: setup(), store, site, feature: 'test', request: long });
    expect(r).toEqual({ ok: false, reason: 'invalid' });
  });

  it('memakai kuota lalu berhenti saat habis', async () => {
    const store = memoryStore();
    const s = setup(2);
    const first = await runAi({ setup: s, store, site, feature: 'test', request: ask, now });
    expect(first).toMatchObject({ ok: true, text: 'Halo', quota: { used: 1, remaining: 1 } });
    await runAi({ setup: s, store, site, feature: 'test', request: ask, now });
    const third = await runAi({ setup: s, store, site, feature: 'test', request: ask, now });
    expect(third).toMatchObject({ ok: false, reason: 'quota_exceeded', quota: { used: 2 } });
  });

  it('galat penyedia → failed, kuota tetap terpakai, isi teks tidak dicatat', async () => {
    const store = memoryStore();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = { run: vi.fn(() => Promise.reject(new Error('down'))) };
    const s = resolveAiSetup({ AI: broken, AI_GATEWAY_ID: 'gw', AI_DAILY_LIMIT: '5' });
    const r = await runAi({ setup: s, store, site, feature: 'test', request: ask, now });
    expect(r).toMatchObject({ ok: false, reason: 'failed', quota: { used: 1 } });
    expect(JSON.stringify(log.mock.calls)).not.toContain('Halo?');
    log.mockRestore();
  });
});
