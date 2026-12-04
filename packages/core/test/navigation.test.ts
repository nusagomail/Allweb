import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { forSite, toSiteId, type SiteScope } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createRedirect,
  deleteRedirect,
  findRedirect,
  getNavigation,
  isCurrentNavHref,
  listRedirects,
  loadSiteNavigation,
  localizeNavHref,
  saveNavigation,
} from '../src';

const seedDir = join(
  dirname(createRequire(import.meta.url).resolve('@allweb/db/testing')),
  '..',
  'seed',
);
const SITE = { defaultLocale: 'id', enabledLocales: ['id', 'en'] } as const;

let a: SiteScope;
let b: SiteScope;
let dispose: () => Promise<void>;
beforeAll(async () => {
  const t = await createTestDb();
  dispose = t.dispose;
  for (const file of ['local.sql', 'content-local.sql']) {
    const sql = readFileSync(join(seedDir, file), 'utf8');
    await t.d1.exec(sql.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
  }
  a = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000a'));
  b = forSite(t.db, toSiteId('00000000-0000-4000-8000-00000000000b'));
});
afterAll(async () => {
  await dispose();
});

describe('navigasi', () => {
  it('simpan → baca; per bahasa & per situs; ganti isi', async () => {
    const items = [
      { label: ' Beranda ', href: '/' },
      {
        label: 'Layanan',
        href: '/layanan',
        children: [{ label: 'Konsultasi', href: '/layanan/konsultasi' }],
      },
      { label: 'Kontak', href: 'mailto:halo@example.com', children: [] },
    ];
    const saved = await saveNavigation(a, 'id', 'header', items);
    expect(saved.ok).toBe(true);
    const menus = await getNavigation(a, 'id');
    expect(menus.header).toEqual([
      { label: 'Beranda', href: '/' },
      {
        label: 'Layanan',
        href: '/layanan',
        children: [{ label: 'Konsultasi', href: '/layanan/konsultasi' }],
      },
      { label: 'Kontak', href: 'mailto:halo@example.com' },
    ]);
    expect(menus.footer).toEqual([]);
    expect((await getNavigation(b, 'id')).header).toEqual([]);

    expect((await saveNavigation(a, 'id', 'header', [{ label: 'Saja', href: '/' }])).ok).toBe(true);
    expect((await getNavigation(a, 'id')).header).toEqual([{ label: 'Saja', href: '/' }]);
  });

  it('menolak href berbahaya, label kosong, dan 3 tingkat', async () => {
    const bad = [
      [{ label: 'x', href: 'javascript:alert(1)' }],
      [{ label: 'x', href: '//evil.example' }],
      [{ label: '  ', href: '/' }],
      [{ label: 'a', href: '/', children: [{ label: 'b', href: '/', children: [] }] }],
      'bukan array',
    ];
    for (const items of bad) {
      const result = await saveNavigation(a, 'en', 'footer', items);
      expect(result.ok, JSON.stringify(items)).toBe(false);
    }
  });

  it('href mengikuti bahasa halaman', async () => {
    expect(localizeNavHref('/kontak', 'en', SITE)).toBe('/en/kontak');
    expect(localizeNavHref('/', 'en', SITE)).toBe('/en/');
    expect(localizeNavHref('/kontak', 'id', SITE)).toBe('/kontak');
    expect(localizeNavHref('/en/about', 'en', SITE)).toBe('/en/about');
    expect(localizeNavHref('/en', 'en', SITE)).toBe('/en');
    expect(localizeNavHref('/entri', 'en', SITE)).toBe('/en/entri');
    expect(localizeNavHref('https://example.com/a', 'en', SITE)).toBe('https://example.com/a');
    expect(localizeNavHref('tel:+62812', 'en', SITE)).toBe('tel:+62812');

    await saveNavigation(a, 'en', 'footer', [
      { label: 'Contact', href: '/kontak', children: [{ label: 'Map', href: '/peta#lokasi' }] },
    ]);
    const nav = await loadSiteNavigation(a, 'en', SITE);
    expect(nav.footer).toEqual([
      {
        label: 'Contact',
        href: '/en/kontak',
        children: [{ label: 'Map', href: '/en/peta#lokasi', children: [] }],
      },
    ]);
    expect(isCurrentNavHref('/en/kontak', '/en/kontak/')).toBe(true);
    expect(isCurrentNavHref('/peta#x', '/peta')).toBe(true);
    expect(isCurrentNavHref('https://x.test/peta', '/peta')).toBe(false);
  });
});

describe('redirect', () => {
  it('tambah → dipakai findRedirect → hapus', async () => {
    const created = await createRedirect(a, { fromPath: '/lama/', toPath: '/baru', code: 301 });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.fromPath).toBe('/lama');
    expect(await findRedirect(a, '/lama')).toEqual({ location: '/baru', status: 301 });
    expect(await findRedirect(b, '/lama')).toBeNull();
    expect((await listRedirects(a)).map((r) => r.fromPath)).toContain('/lama');
    expect(await deleteRedirect(b, created.value.id)).toBeNull();
    expect(await deleteRedirect(a, created.value.id)).not.toBeNull();
    expect(await findRedirect(a, '/lama')).toBeNull();
  });

  it('menolak ganda, beranda, diri sendiri, putaran, dan tujuan tidak aman', async () => {
    expect((await createRedirect(a, { fromPath: '/x1', toPath: '/x2', code: 302 })).ok).toBe(true);
    expect((await createRedirect(a, { fromPath: '/x2', toPath: '/x3' })).ok).toBe(true);
    const cases: [unknown, string][] = [
      [{ fromPath: '/x1', toPath: '/y' }, 'sudah punya redirect'],
      [{ fromPath: '/x1/', toPath: '/y' }, 'sudah punya redirect'],
      [{ fromPath: '/', toPath: '/y' }, 'Beranda'],
      [{ fromPath: '/en', toPath: '/y' }, 'Beranda'],
      [{ fromPath: '/z', toPath: '/z?a=1' }, 'dirinya sendiri'],
      [{ fromPath: '/x3', toPath: '/x1' }, 'putaran'],
      [{ fromPath: '/q?a=1', toPath: '/y' }, '?'],
    ];
    for (const [input, message] of cases) {
      const result = await createRedirect(a, input);
      expect(result.ok, JSON.stringify(input)).toBe(false);
      if (!result.ok) expect(result.issues.map((i) => i.message).join(' ')).toContain(message);
    }
    for (const toPath of ['javascript:alert(1)', '//evil.example', 'http://insecure.example']) {
      expect((await createRedirect(a, { fromPath: '/aman', toPath })).ok).toBe(false);
    }
    expect((await createRedirect(a, { fromPath: '/luar', toPath: 'https://example.com' })).ok).toBe(
      true,
    );
  });
});
