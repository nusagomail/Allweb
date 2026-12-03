/**
 * i18n inti (BLUEPRINT §5 langkah 3, §8): locale dari path.
 * - Bahasa default SITUS di `/` (tanpa prefix); bahasa lain di `/<locale>/...`.
 * - Prefix bahasa default (mis. `/id/x` di situs berbahasa default id) → 301 ke `/x` (satu URL kanonik).
 * - `/en` → 301 ke `/en/`.
 * - Prefix bahasa yang tidak diaktifkan situs → bukan bahasa, diperlakukan sebagai path biasa.
 */
import { LOCALES, type Locale } from '@allweb/db';

import { dictionaries, type MessageKey } from './dictionary';

export { dictionaries, type MessageKey } from './dictionary';
export type { Locale };

export interface LocaleSite {
  defaultLocale: Locale;
  enabledLocales: readonly Locale[];
}

export type LocaleDecision =
  | {
      kind: 'ok';
      locale: Locale;
      /** Path tanpa prefix bahasa, selalu diawali '/'. */ path: string;
    }
  | { kind: 'redirect'; location: string };

const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);

export function decideLocale(url: URL, site: LocaleSite): LocaleDecision {
  const match = /^\/([a-z]{2})(\/.*)?$/.exec(url.pathname);
  const prefix = match?.[1];
  if (!match || !prefix || !isLocale(prefix) || !site.enabledLocales.includes(prefix)) {
    return { kind: 'ok', locale: site.defaultLocale, path: url.pathname };
  }

  const rest = match[2] ?? '';
  const keepQuery = (pathname: string) => {
    const target = new URL(url);
    target.pathname = pathname;
    return target.toString();
  };

  if (prefix === site.defaultLocale) {
    return { kind: 'redirect', location: keepQuery(rest || '/') };
  }
  if (rest === '') {
    return { kind: 'redirect', location: keepQuery(`/${prefix}/`) };
  }
  return { kind: 'ok', locale: prefix, path: rest };
}

/** Path publik untuk `path` (tanpa prefix) dalam `locale` di situs ini. */
export function localizePath(path: string, locale: Locale, site: LocaleSite): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (locale === site.defaultLocale) return clean;
  return clean === '/' ? `/${locale}/` : `/${locale}${clean}`;
}

/** Versi halaman ini di semua bahasa aktif situs (untuk pemilih bahasa & hreflang). */
export function localeAlternates(
  path: string,
  site: LocaleSite,
): { locale: Locale; path: string }[] {
  return site.enabledLocales.map((locale) => ({ locale, path: localizePath(path, locale, site) }));
}

export type Translator = (key: MessageKey, params?: Record<string, string | number>) => string;

/** Fungsi terjemahan untuk satu bahasa. Placeholder `{nama}` diganti dari `params`. */
export function createTranslator(locale: Locale): Translator {
  const dict = dictionaries[locale];
  return (key, params) =>
    dict[key].replace(/\{(\w+)\}/g, (whole, name: string) =>
      params && name in params ? String(params[name]) : whole,
    );
}
