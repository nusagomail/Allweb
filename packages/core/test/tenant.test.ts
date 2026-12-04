import { createSite, domains, newId, type Db, type SiteId } from '@allweb/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  bumpContentVersion,
  decideHost,
  getContentVersion,
  invalidateTenant,
  canonicalOrigin,
  resolveTenant,
  TENANT_KV_PREFIX,
} from '../src';
import { createTestEnv } from './helpers';

let env: Awaited<ReturnType<typeof createTestEnv>>;
beforeEach(async () => {
  env = await createTestEnv();
});
afterEach(async () => {
  await env.dispose();
});

async function addSite(db: Db, slug: string, hostnames: string[]) {
  const site = await createSite(db, { slug, name: `Situs ${slug}`, status: 'active' });
  await db.insert(domains).values(
    hostnames.map((hostname, i) => ({
      id: newId(),
      siteId: site.id,
      hostname,
      isPrimary: i === 0,
    })),
  );
  return site;
}

describe('decideHost', () => {
  it('menerima hostname biasa (huruf kecil, tanpa titik akhir)', () => {
    expect(decideHost(new URL('https://Contoh.ID./x'))).toEqual({
      kind: 'ok',
      hostname: 'contoh.id',
    });
  });

  it('www → 301 ke versi tanpa www, path & query tetap', () => {
    expect(decideHost(new URL('https://www.contoh.id/blog?p=2'))).toEqual({
      kind: 'redirect',
      location: 'https://contoh.id/blog?p=2',
    });
  });

  it('menolak IP / hostname tidak valid', () => {
    expect(decideHost(new URL('http://127.0.0.1:4321/'))).toEqual({ kind: 'invalid' });
  });
});

describe('resolveTenant', () => {
  it('menemukan situs pemilik hostname, situs lain tidak tertukar', async () => {
    const a = await addSite(env.db, 'situs-a', ['a.test', 'alias-a.test']);
    const b = await addSite(env.db, 'situs-b', ['b.test']);
    const memory = new Map();
    expect((await resolveTenant('a.test', { ...env, memory }))?.id).toBe(a.id);
    expect((await resolveTenant('alias-a.test', { ...env, memory }))?.id).toBe(a.id);
    expect((await resolveTenant('b.test', { ...env, memory }))?.id).toBe(b.id);
  });

  it('membawa domain utama; origin kanonik memakai domain utama', async () => {
    await addSite(env.db, 'situs-a', ['a.test', 'alias-a.test']);
    const site = await resolveTenant('alias-a.test', { ...env, memory: new Map() });
    expect(site?.primaryHostname).toBe('a.test');
    expect(typeof site?.updatedAt).toBe('number');
    if (!site) return;
    expect(canonicalOrigin(site, new URL('https://alias-a.test/x'))).toBe('https://a.test');
    expect(canonicalOrigin(site, new URL('http://a.test:4329/x'))).toBe('http://a.test:4329');
    expect(canonicalOrigin({ primaryHostname: null }, new URL('https://p.dev/x'))).toBe(
      'https://p.dev',
    );
  });

  it('hostname tak terdaftar → null', async () => {
    await expect(resolveTenant('asing.test', { ...env, memory: new Map() })).resolves.toBeNull();
  });

  it('hasil disimpan di KV, lalu dibaca dari KV tanpa D1', async () => {
    const a = await addSite(env.db, 'situs-a', ['a.test']);
    await resolveTenant('a.test', { ...env, memory: new Map() });
    expect(await env.kv.get(TENANT_KV_PREFIX + 'a.test', 'json')).toMatchObject({
      site: { id: a.id },
    });

    // Hapus dari D1: isolate baru (memori kosong) tetap dapat dari KV.
    await env.db.delete(domains);
    expect((await resolveTenant('a.test', { ...env, memory: new Map() }))?.id).toBe(a.id);
  });

  it('memori isolate dipakai sampai kedaluwarsa (30 detik)', async () => {
    const a = await addSite(env.db, 'situs-a', ['a.test']);
    const memory = new Map();
    let t = 1_000;
    const now = () => t;
    await resolveTenant('a.test', { ...env, memory, now });
    await env.kv.delete(TENANT_KV_PREFIX + 'a.test');
    await env.db.delete(domains);

    expect((await resolveTenant('a.test', { ...env, memory, now }))?.id).toBe(a.id);
    t += 31_000;
    await expect(resolveTenant('a.test', { ...env, memory, now })).resolves.toBeNull();
  });

  it('isi KV yang rusak diabaikan dan diambil ulang dari D1', async () => {
    const a = await addSite(env.db, 'situs-a', ['a.test']);
    await env.kv.put(TENANT_KV_PREFIX + 'a.test', '{"site":{"id":"bukan-uuid"}}');
    expect((await resolveTenant('a.test', { ...env, memory: new Map() }))?.id).toBe(a.id);
  });

  it('invalidateTenant menghapus cache KV', async () => {
    await addSite(env.db, 'situs-a', ['a.test']);
    await resolveTenant('a.test', { ...env, memory: new Map() });
    await invalidateTenant(env.kv, 'a.test');
    await expect(env.kv.get(TENANT_KV_PREFIX + 'a.test')).resolves.toBeNull();
  });
});

describe('content_version', () => {
  it('default 0, naik setiap publish, per situs', async () => {
    const a = newId() as SiteId;
    const b = newId() as SiteId;
    expect(await getContentVersion(env.kv, a)).toBe(0);
    expect(await bumpContentVersion(env.kv, a)).toBe(1);
    expect(await bumpContentVersion(env.kv, a)).toBe(2);
    expect(await getContentVersion(env.kv, b)).toBe(0);
  });

  it('nilai rusak dianggap 0', async () => {
    const a = newId() as SiteId;
    await env.kv.put(`site:cv:${a}`, 'abc');
    expect(await getContentVersion(env.kv, a)).toBe(0);
  });
});
