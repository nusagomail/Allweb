import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { forSite, getSiteBySlug, toSiteId, type Db, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  addDomain,
  checkDomain,
  createSiteFromWizard,
  getPageForEditor,
  listDomains,
  listPagesForAdmin,
  normalizeHostnameInput,
  readNewSiteForm,
  removeDomain,
  setPrimaryDomain,
  slugFromName,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const ACTOR = 'pemilik@example.com';

let db: Db;
let a: SiteScope;
let dispose: () => Promise<void>;
beforeAll(async () => {
  const t = await createTestDb();
  dispose = t.dispose;
  db = t.db;
  const sql = readFileSync(join(seedDir, 'local.sql'), 'utf8');
  await t.d1.exec(sql.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
  a = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000a'));
});
afterAll(async () => {
  await dispose();
});

describe('domain', () => {
  it('normalisasi isian pemilik', () => {
    expect(normalizeHostnameInput(' https://TokoAnda.com/kontak?x=1 ')).toBe('tokoanda.com');
    expect(normalizeHostnameInput('tokoanda.com:443')).toBe('tokoanda.com');
    expect(normalizeHostnameInput('tokoanda.com.')).toBe('tokoanda.com');
  });

  it('tambah → utama otomatis bila pertama; ganti utama; hapus utama → pengganti', async () => {
    const before = (await listDomains(a)).length;
    const first = await addDomain(db, a, 'https://Kopi-Uji.ID/');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.hostname).toBe('kopi-uji.id');
    // Demo A sudah punya domain utama (localhost) → domain baru bukan utama.
    expect(first.value.isPrimary).toBe(before === 0);

    const promoted = await setPrimaryDomain(a, first.value.id);
    expect(promoted?.isPrimary).toBe(true);
    const list = await listDomains(a);
    expect(list.filter((d) => d.isPrimary).map((d) => d.hostname)).toEqual(['kopi-uji.id']);
    expect(list[0]?.hostname).toBe('kopi-uji.id');

    expect(await removeDomain(a, first.value.id)).not.toBeNull();
    const after = await listDomains(a);
    expect(after.filter((d) => d.isPrimary)).toHaveLength(after.length > 0 ? 1 : 0);
  });

  it('menolak domain tidak valid, www, dan milik situs lain', async () => {
    const cases: [string, string][] = [
      ['bukan domain', 'tidak valid'],
      ['tokoanda', 'tidak valid'],
      ['www.tokoanda.com', 'www'],
      ['situs-b.localhost', 'Situs Demo B'],
    ];
    for (const [input, message] of cases) {
      const r = await addDomain(db, a, input);
      expect(r.ok, input).toBe(false);
      if (!r.ok) expect(r.issues[0]?.message).toContain(message);
    }
  });

  it('domain situs lain tidak bisa dihapus/dijadikan utama lewat situs ini', async () => {
    const b = forSite(db, toSiteId('00000000-0000-4000-8000-00000000000b'));
    const [bDomain] = await listDomains(b);
    expect(bDomain).toBeDefined();
    if (!bDomain) return;
    expect(await setPrimaryDomain(a, bDomain.id)).toBeNull();
    expect(await removeDomain(a, bDomain.id)).toBeNull();
    expect(await listDomains(b)).toHaveLength(1);
  });

  it('cek koneksi: id situs cocok, halaman lain, atau tidak terjangkau', async () => {
    const answer =
      (body: string, status = 200): typeof fetch =>
      // eslint-disable-next-line @typescript-eslint/require-await
      async () =>
        new Response(body, { status });
    expect(await checkDomain('x.id', 'abc', answer('abc\n'))).toEqual({ status: 'connected' });
    expect(await checkDomain('x.id', 'abc', answer('lain'))).toEqual({
      status: 'other',
      httpStatus: 200,
    });
    expect(await checkDomain('x.id', 'abc', answer('', 404))).toEqual({
      status: 'other',
      httpStatus: 404,
    });
    const fail: typeof fetch = () => Promise.reject(new Error('dns'));
    expect(await checkDomain('x.id', 'abc', fail)).toEqual({ status: 'unreachable' });
  });
});

describe('wizard situs baru', () => {
  const form = (entries: [string, string][]) => {
    const f = new FormData();
    for (const [k, v] of entries) f.append(k, v);
    return f;
  };

  it('alamat admin dari nama', () => {
    expect(slugFromName('Kopi Nusa & Co.')).toBe('kopi-nusa-co');
    expect(slugFromName('Café Ñusa')).toBe('cafe-nusa');
  });

  it('buat situs: draf, modul, domain utama, beranda draf', async () => {
    const input = readNewSiteForm(
      form([
        ['name', 'Bengkel Maju'],
        ['slug', ''],
        ['themeSlug', '_base'],
        ['enabledLocales', 'id'],
        ['defaultLocale', 'id'],
        ['blog', 'on'],
        ['domain', 'BengkelMaju.com'],
      ]),
    );
    const result = await createSiteFromWizard(db, input, ACTOR);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { site, domain } = result.value;
    expect(site).toMatchObject({
      slug: 'bengkel-maju',
      status: 'draft',
      enabledLocales: ['id'],
      modules: { blog: true, tools: false, ai: false },
    });
    expect(domain).toBe('bengkelmaju.com');
    const scope = forSite(db, site.id);
    expect(await listDomains(scope)).toMatchObject([
      { hostname: 'bengkelmaju.com', isPrimary: true },
    ]);
    const [home] = await listPagesForAdmin(scope, new Date());
    expect(home).toMatchObject({ slug: 'home', state: 'draft', titles: { id: 'Beranda' } });
    expect(await getPageForEditor(scope, home?.id ?? '', new Date())).not.toBeNull();
  });

  it('ditolak tanpa menyimpan: slug/domain terpakai, bahasa utama tidak aktif', async () => {
    const base = {
      name: 'Situs Lain',
      slug: 'situs-lain',
      themeSlug: '_base',
      enabledLocales: ['id'],
      defaultLocale: 'id',
      blog: false,
      domain: '',
    };
    const cases: [Record<string, unknown>, string][] = [
      [{ slug: 'demo-a' }, 'slug'],
      [{ slug: 'new' }, 'slug'],
      [{ domain: 'bengkelmaju.com' }, 'domain'],
      [{ defaultLocale: 'en' }, 'defaultLocale'],
      [{ themeSlug: 'tidak-ada' }, 'themeSlug'],
      [{ name: '' }, 'name'],
      [{ slug: 'Huruf Besar' }, 'slug'],
    ];
    for (const [over, path] of cases) {
      const r = await createSiteFromWizard(db, { ...base, ...over }, ACTOR);
      expect(r.ok, JSON.stringify(over)).toBe(false);
      if (!r.ok) expect(r.issues.map((i) => i.path)).toContain(path);
    }
    expect(await getSiteBySlug(db, 'situs-lain')).toBeNull();
  });
});
