import { describe, expect, it } from 'vitest';

import {
  createTranslator,
  decideLocale,
  dictionaries,
  localeAlternates,
  localizePath,
  type LocaleSite,
} from '../src';

const idSite: LocaleSite = { defaultLocale: 'id', enabledLocales: ['id', 'en'] };
const enSite: LocaleSite = { defaultLocale: 'en', enabledLocales: ['en', 'id'] };
const idOnly: LocaleSite = { defaultLocale: 'id', enabledLocales: ['id'] };
const u = (path: string) => new URL(`https://contoh.id${path}`);

describe('decideLocale', () => {
  it('tanpa prefix = bahasa default situs', () => {
    expect(decideLocale(u('/'), idSite)).toEqual({ kind: 'ok', locale: 'id', path: '/' });
    expect(decideLocale(u('/tentang'), enSite)).toEqual({
      kind: 'ok',
      locale: 'en',
      path: '/tentang',
    });
  });

  it('prefix bahasa lain yang aktif', () => {
    expect(decideLocale(u('/en/'), idSite)).toEqual({ kind: 'ok', locale: 'en', path: '/' });
    expect(decideLocale(u('/en/about'), idSite)).toEqual({
      kind: 'ok',
      locale: 'en',
      path: '/about',
    });
    expect(decideLocale(u('/id/tentang'), enSite)).toEqual({
      kind: 'ok',
      locale: 'id',
      path: '/tentang',
    });
  });

  it('prefix bahasa default → 301 ke URL tanpa prefix (query tetap)', () => {
    expect(decideLocale(u('/id/tentang?x=1'), idSite)).toEqual({
      kind: 'redirect',
      location: 'https://contoh.id/tentang?x=1',
    });
    expect(decideLocale(u('/id'), idSite)).toEqual({
      kind: 'redirect',
      location: 'https://contoh.id/',
    });
  });

  it('/en tanpa garis miring → /en/', () => {
    expect(decideLocale(u('/en'), idSite)).toEqual({
      kind: 'redirect',
      location: 'https://contoh.id/en/',
    });
  });

  it('bahasa tidak aktif / tidak dikenal = path biasa (nanti 404)', () => {
    expect(decideLocale(u('/en/about'), idOnly)).toEqual({
      kind: 'ok',
      locale: 'id',
      path: '/en/about',
    });
    expect(decideLocale(u('/fr/'), idSite)).toEqual({ kind: 'ok', locale: 'id', path: '/fr/' });
    expect(decideLocale(u('/english'), idSite)).toEqual({
      kind: 'ok',
      locale: 'id',
      path: '/english',
    });
  });
});

describe('localizePath & alternates', () => {
  it('membangun path sesuai bahasa default situs', () => {
    expect(localizePath('/', 'id', idSite)).toBe('/');
    expect(localizePath('/', 'en', idSite)).toBe('/en/');
    expect(localizePath('/about', 'en', idSite)).toBe('/en/about');
    expect(localizePath('tentang', 'id', enSite)).toBe('/id/tentang');
  });

  it('pulang-pergi: localizePath lalu decideLocale menghasilkan path & bahasa semula', () => {
    for (const site of [idSite, enSite]) {
      for (const locale of site.enabledLocales) {
        for (const path of ['/', '/a', '/a/b']) {
          expect(decideLocale(u(localizePath(path, locale, site)), site)).toEqual({
            kind: 'ok',
            locale,
            path,
          });
        }
      }
    }
  });

  it('alternates hanya bahasa yang aktif', () => {
    expect(localeAlternates('/x', idSite)).toEqual([
      { locale: 'id', path: '/x' },
      { locale: 'en', path: '/en/x' },
    ]);
    expect(localeAlternates('/x', idOnly)).toEqual([{ locale: 'id', path: '/x' }]);
  });
});

describe('kamus & translator', () => {
  it('semua bahasa punya kunci yang sama dan tidak ada teks kosong', () => {
    const keys = Object.keys(dictionaries.id).sort();
    for (const dict of Object.values(dictionaries)) {
      expect(Object.keys(dict).sort()).toEqual(keys);
      for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
    }
  });

  it('placeholder ikut bahasa & parameter', () => {
    expect(createTranslator('en')('demo.clicks', { count: 3 })).toBe(
      'Islands active: clicked 3 times',
    );
    expect(createTranslator('id')('footer.copyright', { year: 2026, site: 'Demo' })).toBe(
      '© 2026 Demo. Hak cipta dilindungi.',
    );
    // Parameter yang tidak diberikan dibiarkan (mudah terlihat saat review).
    expect(createTranslator('id')('demo.clicks')).toBe('Islands aktif: diklik {count} kali');
  });
});
