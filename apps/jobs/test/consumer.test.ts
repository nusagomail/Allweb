import { fakeEmbedder, type IndexVector, type VectorStore } from '@allweb/module-ai';
import { describe, expect, it, vi } from 'vitest';

import { processIndexMessage, type IndexDeps, type IndexSite } from '../src/consumer';

const SITE = '22222222-2222-4222-8222-222222222222';
const job = { siteId: SITE, kind: 'page', id: 'p1' };

function deps(over: Partial<IndexDeps<IndexSite>> = {}) {
  const vectors = new Map<string, IndexVector>();
  const store: VectorStore = {
    upsert: (list) => {
      list.forEach((v) => vectors.set(v.id, v));
      return Promise.resolve();
    },
    deleteByIds: (ids) => {
      ids.forEach((id) => vectors.delete(id));
      return Promise.resolve();
    },
  };
  const requeue = vi.fn(() => Promise.resolve());
  const d: IndexDeps<IndexSite> = {
    getSite: () =>
      Promise.resolve({ id: SITE, modules: { ai: true }, enabledLocales: ['id', 'en'] }),
    content: () =>
      Promise.resolve({
        kind: 'present',
        load: (locale) =>
          Promise.resolve(
            locale === 'id'
              ? { title: 'Tentang', path: '/tentang', text: 'Kami toko roti.' }
              : null,
          ),
      }),
    embedder: fakeEmbedder(),
    store,
    requeue,
    now: new Date('2026-12-05T00:00:00Z'),
    ...over,
  };
  return { d, vectors, requeue };
}

describe('processIndexMessage', () => {
  it('mengindex bahasa yang tampil saja', async () => {
    const { d, vectors } = deps();
    const r = await processIndexMessage(job, d);
    expect(r).toEqual({ status: 'indexed', outcome: { chunks: { id: 1, en: 0 } } });
    expect([...vectors.keys()]).toEqual(['p:p1:id:0']);
  });

  it('pesan rusak diabaikan; situs tanpa modul AI dilewati', async () => {
    expect(await processIndexMessage({ siteId: 'x' }, deps().d)).toEqual({ status: 'invalid' });
    const off = deps({
      getSite: () => Promise.resolve({ id: SITE, modules: {}, enabledLocales: ['id'] }),
    });
    expect(await processIndexMessage(job, off.d)).toEqual({
      status: 'skipped',
      reason: 'module_off',
    });
    expect(off.vectors.size).toBe(0);
    const gone = deps({ getSite: () => Promise.resolve(null) });
    expect((await processIndexMessage(job, gone.d)).status).toBe('skipped');
  });

  it('artikel terjadwal dikirim ulang mendekati jadwalnya', async () => {
    const { d, requeue, vectors } = deps({
      content: () => Promise.resolve({ kind: 'scheduled', at: new Date('2026-12-05T01:00:00Z') }),
    });
    const r = await processIndexMessage({ ...job, kind: 'post' }, d);
    expect(r).toEqual({ status: 'requeued', delaySeconds: 3605 });
    expect(requeue).toHaveBeenCalledWith({ ...job, kind: 'post' }, 3605);
    expect(vectors.size).toBe(0);
  });

  it('konten yang hilang menghapus vektornya', async () => {
    const { d, vectors } = deps();
    await processIndexMessage(job, d);
    d.content = () => Promise.resolve({ kind: 'missing' });
    await processIndexMessage(job, d);
    expect(vectors.size).toBe(0);
  });
});
