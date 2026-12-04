import { asc, desc, eq, like } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  auditLog,
  createSite,
  domains,
  findSiteByHostname,
  forSite,
  getSiteBySlug,
  listAuditLog,
  listPrimaryHostnames,
  listSiteHostnames,
  listSites,
  newId,
  recordAudit,
  toSiteId,
  updateSite,
  type ScopedInsert,
  type ScopedUpdate,
  type Db,
  type Site,
} from '../src/index';
import { createTestDb } from './helpers';

let db: Db;
let d1: D1Database;
let dispose: () => Promise<void>;

beforeEach(async () => {
  ({ db, d1, dispose } = await createTestDb());
});
afterEach(async () => {
  await dispose();
});

async function twoSites(): Promise<[Site, Site]> {
  const a = await createSite(db, { slug: 'kopi-nusa', name: 'Kopi Nusa' });
  const b = await createSite(db, { slug: 'bengkel-jaya', name: 'Bengkel Jaya', themeSlug: 'bold' });
  return [a, b];
}

describe('migrasi', () => {
  it('membuat tabel sites dan domains', async () => {
    const res = await d1
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all<{ name: string }>();
    const names = res.results.map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(['sites', 'domains']));
  });
});

describe('platform: sites', () => {
  it('membuat situs dengan default yang benar', async () => {
    const site = await createSite(db, { slug: 'kopi-nusa', name: 'Kopi Nusa' });
    expect(site).toMatchObject({
      slug: 'kopi-nusa',
      themeSlug: '_base',
      defaultLocale: 'id',
      enabledLocales: ['id', 'en'],
      status: 'draft',
      settings: {},
      modules: {},
    });
    expect(site.createdAt).toBeInstanceOf(Date);
    expect(() => toSiteId(site.id)).not.toThrow();
  });

  it('menolak input tidak valid (Zod)', async () => {
    await expect(createSite(db, { slug: 'Bukan Slug!', name: 'X' })).rejects.toThrow();
    await expect(
      createSite(db, { slug: 'abc', name: 'X', defaultLocale: 'en', enabledLocales: ['id'] }),
    ).rejects.toThrow();
  });

  it('slug unik', async () => {
    await createSite(db, { slug: 'kopi-nusa', name: 'A' });
    await expect(createSite(db, { slug: 'kopi-nusa', name: 'B' })).rejects.toThrow();
  });

  it('listSites mengembalikan semua situs', async () => {
    await twoSites();
    expect((await listSites(db)).map((s) => s.slug)).toEqual(['bengkel-jaya', 'kopi-nusa']);
  });
});

describe('platform: findSiteByHostname', () => {
  it('menemukan situs dari hostname (tidak peka huruf besar/kecil)', async () => {
    const [a, b] = await twoSites();
    await forSite(db, a.id).insert(domains, {
      id: newId(),
      hostname: 'kopinusa.id',
      isPrimary: true,
    });
    await forSite(db, b.id).insert(domains, { id: newId(), hostname: 'bengkeljaya.com' });

    expect((await findSiteByHostname(db, 'kopinusa.id'))?.id).toBe(a.id);
    expect((await findSiteByHostname(db, 'KopiNusa.ID'))?.id).toBe(a.id);
    expect((await findSiteByHostname(db, 'bengkeljaya.com'))?.id).toBe(b.id);
  });

  it('null untuk hostname tak dikenal atau tidak valid', async () => {
    expect(await findSiteByHostname(db, 'tidak-ada.com')).toBeNull();
    expect(await findSiteByHostname(db, "x' OR 1=1 --")).toBeNull();
  });
});

describe('constraint domains', () => {
  it('hostname unik lintas situs', async () => {
    const [a, b] = await twoSites();
    await forSite(db, a.id).insert(domains, { id: newId(), hostname: 'sama.com' });
    await expect(
      forSite(db, b.id).insert(domains, { id: newId(), hostname: 'sama.com' }),
    ).rejects.toThrow();
  });

  it('maksimal satu domain utama per situs', async () => {
    const [a] = await twoSites();
    const scope = forSite(db, a.id);
    await scope.insert(domains, { id: newId(), hostname: 'a.com', isPrimary: true });
    await expect(
      scope.insert(domains, { id: newId(), hostname: 'b.com', isPrimary: true }),
    ).rejects.toThrow();
  });

  it('hostname wajib lowercase di level database', async () => {
    const [a] = await twoSites();
    await expect(
      forSite(db, a.id).insert(domains, { id: newId(), hostname: 'BESAR.com' }),
    ).rejects.toThrow();
  });
});

describe('forSite: isolasi antar-situs', () => {
  it('hanya melihat, mengubah, dan menghapus data situsnya sendiri', async () => {
    const [a, b] = await twoSites();
    const scopeA = forSite(db, a.id);
    const scopeB = forSite(db, b.id);
    const [domA] = await scopeA.insert(domains, { id: newId(), hostname: 'a.com' });
    await scopeB.insert(domains, { id: newId(), hostname: 'b.com' });
    if (!domA) throw new Error('insert gagal');

    expect((await scopeA.findMany(domains)).map((d) => d.hostname)).toEqual(['a.com']);
    expect(await scopeB.findFirst(domains, eq(domains.id, domA.id))).toBeNull();

    // Situs B tidak bisa mengubah/menghapus domain milik A walau tahu id-nya.
    expect(
      await scopeB.update(domains, { hostname: 'dibajak.com' }, eq(domains.id, domA.id)),
    ).toEqual([]);
    expect(await scopeB.delete(domains, eq(domains.id, domA.id))).toEqual([]);
    expect((await scopeA.findFirst(domains, eq(domains.id, domA.id)))?.hostname).toBe('a.com');
  });

  it('insert selalu memakai siteId scope, walau input mencoba menimpanya', async () => {
    const [a, b] = await twoSites();
    const sneaky = { id: newId(), hostname: 'x.com', siteId: b.id } as unknown as ScopedInsert<
      typeof domains
    >;
    const [row] = await forSite(db, a.id).insert(domains, sneaky);
    expect(row?.siteId).toBe(a.id);
  });

  it('update tidak bisa memindahkan data ke situs lain', async () => {
    const [a, b] = await twoSites();
    const scopeA = forSite(db, a.id);
    const [dom] = await scopeA.insert(domains, { id: newId(), hostname: 'pindah.com' });
    if (!dom) throw new Error('insert gagal');
    const sneaky = { siteId: b.id, hostname: 'pindah2.com' } as unknown as ScopedUpdate<
      typeof domains
    >;
    const [updated] = await scopeA.update(domains, sneaky, eq(domains.id, dom.id));
    expect(updated).toMatchObject({ siteId: a.id, hostname: 'pindah2.com' });
  });

  it('findMany mendukung urutan & paginasi; count tetap ter-scope', async () => {
    const [a, b] = await twoSites();
    const scopeA = forSite(db, a.id);
    await scopeA.insert(
      domains,
      ['c.com', 'a.com', 'b.com'].map((hostname) => ({ id: newId(), hostname })),
    );
    await forSite(db, b.id).insert(domains, { id: newId(), hostname: 'z.com' });

    const page = await scopeA.findMany(domains, undefined, {
      orderBy: asc(domains.hostname),
      limit: 2,
      offset: 1,
    });
    expect(page.map((d) => d.hostname)).toEqual(['b.com', 'c.com']);
    const sorted = await scopeA.findMany(domains, like(domains.hostname, '%.com'), {
      orderBy: [desc(domains.hostname)],
    });
    expect(sorted.map((d) => d.hostname)).toEqual(['c.com', 'b.com', 'a.com']);
    expect(await scopeA.count(domains)).toBe(3);
    expect(await scopeA.count(domains, eq(domains.hostname, 'z.com'))).toBe(0);
  });

  it('menolak siteId kosong', () => {
    expect(() => forSite(db, '' as ReturnType<typeof toSiteId>)).toThrow();
  });

  it('domain ikut terhapus saat situs dihapus (cascade)', async () => {
    const [a] = await twoSites();
    await forSite(db, a.id).insert(domains, { id: newId(), hostname: 'hapus.com' });
    await d1.prepare('PRAGMA foreign_keys = ON').run();
    await d1.prepare('DELETE FROM sites WHERE id = ?').bind(a.id).run();
    expect(await findSiteByHostname(db, 'hapus.com')).toBeNull();
    const left = await d1.prepare('SELECT count(*) AS n FROM domains').first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});

describe('platform: audit log', () => {
  it('mencatat aksi situs & platform, daftar terbaru dulu, bisa difilter', async () => {
    const [a, b] = await twoSites();
    await recordAudit(db, {
      actor: 'admin@example.com',
      siteId: null,
      action: 'site.create',
      entity: 'site',
      entityId: a.id,
    });
    await recordAudit(db, {
      actor: 'admin@example.com',
      siteId: a.id,
      action: 'page.publish',
      entity: 'page',
      entityId: 'p1',
      diff: { status: ['draft', 'published'] },
    });
    await recordAudit(db, {
      actor: 'admin@example.com',
      siteId: b.id,
      action: 'post.update',
      entity: 'post',
    });

    const all = await listAuditLog(db);
    expect(all).toHaveLength(3);
    expect(all.map((r) => r.action)).toEqual(['post.update', 'page.publish', 'site.create']);
    expect(all[1]?.diff).toEqual({ status: ['draft', 'published'] });
    expect(all[0]?.entityId).toBeNull();

    expect((await listAuditLog(db, { siteId: a.id })).map((r) => r.action)).toEqual([
      'page.publish',
    ]);
    expect((await listAuditLog(db, { siteId: null })).map((r) => r.action)).toEqual([
      'site.create',
    ]);
    expect(await listAuditLog(db, { limit: 1 })).toHaveLength(1);
    // Isolasi: lewat forSite hanya baris situs itu.
    expect(await forSite(db, b.id).count(auditLog)).toBe(1);
  });

  it('menolak input tidak valid', async () => {
    const bad = [
      { actor: 'bukan-email', siteId: null, action: 'site.create', entity: 'site' },
      { actor: 'a@example.com', siteId: null, action: 'Hapus Semua', entity: 'site' },
      { actor: 'a@example.com', siteId: 'bukan-uuid', action: 'site.create', entity: 'site' },
    ];
    for (const input of bad) {
      await expect(recordAudit(db, input as Parameters<typeof recordAudit>[1])).rejects.toThrow();
    }
    expect(await listAuditLog(db)).toHaveLength(0);
  });
});

describe('platform: admin', () => {
  it('situs per slug dan hostname utama', async () => {
    const [a, b] = await twoSites();
    await db.insert(domains).values([
      { id: newId(), siteId: a.id, hostname: 'kopinusa.id', isPrimary: true },
      { id: newId(), siteId: a.id, hostname: 'www2.kopinusa.id', isPrimary: false },
    ]);
    expect((await getSiteBySlug(db, 'kopi-nusa'))?.id).toBe(a.id);
    expect(await getSiteBySlug(db, 'tidak-ada')).toBeNull();
    expect(await getSiteBySlug(db, "x' OR 1=1 --")).toBeNull();
    const hosts = await listPrimaryHostnames(db);
    expect(hosts.get(a.id)).toBe('kopinusa.id');
    expect(hosts.has(b.id)).toBe(false);
  });
});

describe('platform: updateSite', () => {
  it('mengubah field yang dikirim saja; situs lain tidak tersentuh', async () => {
    const [a, b] = await twoSites();
    const updated = await updateSite(db, a.id, {
      name: 'Kopi Nusa Baru',
      status: 'active',
      enabledLocales: ['id'],
      defaultLocale: 'id',
      modules: { blog: true },
      settings: { seo: { aiBots: 'block' } },
    });
    expect(updated).toMatchObject({
      name: 'Kopi Nusa Baru',
      status: 'active',
      enabledLocales: ['id'],
      modules: { blog: true },
      settings: { seo: { aiBots: 'block' } },
      themeSlug: '_base',
    });
    expect((await getSiteBySlug(db, 'bengkel-jaya'))?.name).toBe(b.name);
    expect(await updateSite(db, toSiteId(newId()), { name: 'X' })).toBeNull();
  });

  it('menolak bahasa utama di luar bahasa aktif (juga terhadap nilai tersimpan)', async () => {
    const [a] = await twoSites();
    await expect(
      updateSite(db, a.id, { defaultLocale: 'en', enabledLocales: ['id'] }),
    ).rejects.toThrow();
    // Bahasa utama tersimpan 'id' → menonaktifkan 'id' saja ditolak.
    await expect(updateSite(db, a.id, { enabledLocales: ['en'] })).rejects.toThrow();
    await expect(updateSite(db, a.id, { enabledLocales: ['id', 'id'] })).rejects.toThrow();
    await expect(updateSite(db, a.id, { name: '  ' })).rejects.toThrow();
    expect((await getSiteBySlug(db, 'kopi-nusa'))?.enabledLocales).toEqual(['id', 'en']);
  });

  it('daftar hostname per situs', async () => {
    const [a, b] = await twoSites();
    await db.insert(domains).values([
      { id: newId(), siteId: a.id, hostname: 'kopinusa.id', isPrimary: true },
      { id: newId(), siteId: a.id, hostname: 'www.kopinusa.id', isPrimary: false },
      { id: newId(), siteId: b.id, hostname: 'bengkeljaya.com', isPrimary: true },
    ]);
    expect((await listSiteHostnames(db, a.id)).sort()).toEqual(['kopinusa.id', 'www.kopinusa.id']);
  });
});
