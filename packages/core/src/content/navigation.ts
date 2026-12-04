/**
 * Menu navigasi per situs, per bahasa, per lokasi (header/footer) — ADR 0017.
 * Disimpan di tabel `navigation`; maksimal 2 tingkat (`navItemsSchema`).
 * Path internal ditulis TANPA prefix bahasa ("/kontak"); prefix ditambahkan saat tampil
 * sesuai bahasa halaman, jadi menu bahasa Inggris otomatis menuju "/en/kontak".
 */
import {
  LOCALES,
  NAV_LOCATIONS,
  navigation,
  navItemsSchema,
  type Locale,
  type NavItem,
  type NavItemInput,
  type SiteScope,
} from '@allweb/db';
import { and, eq } from 'drizzle-orm';

import { localizePath, type LocaleSite } from '../i18n';
import { zodIssues, type ValidationResult } from './editing';

export type NavLocation = (typeof NAV_LOCATIONS)[number];
export type NavMenus = Record<NavLocation, NavItem[]>;

export interface SiteNavItem {
  label: string;
  href: string;
  children: SiteNavItem[];
}
export type SiteNavigation = Record<NavLocation, SiteNavItem[]>;

const emptyMenus = (): NavMenus => ({ header: [], footer: [] });

/** Menu tersimpan (apa adanya) untuk satu bahasa. Belum pernah diisi → daftar kosong. */
export async function getNavigation(scope: SiteScope, locale: Locale): Promise<NavMenus> {
  const rows = await scope.findMany(navigation, eq(navigation.locale, locale));
  const menus = emptyMenus();
  for (const row of rows) {
    const parsed = navItemsSchema.safeParse(row.items);
    if (parsed.success) menus[row.location] = parsed.data.map(toNavItem);
  }
  return menus;
}

const toNavItem = (item: NavItemInput): NavItem =>
  item.children && item.children.length > 0
    ? { label: item.label, href: item.href, children: item.children.map(toNavItem) }
    : { label: item.label, href: item.href };

/** Simpan satu menu (menggantikan seluruh isinya). Input dari admin divalidasi Zod. */
export async function saveNavigation(
  scope: SiteScope,
  locale: Locale,
  location: NavLocation,
  items: unknown,
): Promise<ValidationResult<NavItem[]>> {
  if (!(LOCALES as readonly string[]).includes(locale))
    return { ok: false, issues: [{ path: 'locale', message: 'Bahasa tidak dikenal' }] };
  if (!(NAV_LOCATIONS as readonly string[]).includes(location))
    return { ok: false, issues: [{ path: 'location', message: 'Lokasi menu tidak dikenal' }] };
  const parsed = navItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error, 'items') };
  const value = parsed.data.map(toNavItem);
  const where = and(eq(navigation.locale, locale), eq(navigation.location, location));
  const existing = await scope.findFirst(navigation, where);
  if (existing) await scope.update(navigation, { items: value, updatedAt: new Date() }, where);
  else await scope.insert(navigation, { id: crypto.randomUUID(), locale, location, items: value });
  return { ok: true, value };
}

/**
 * Href menu untuk bahasa halaman: path internal tanpa prefix bahasa diberi prefix
 * (`localizePath`); path yang sudah berprefix bahasa aktif, URL luar, mailto/tel apa adanya.
 */
export function localizeNavHref(href: string, locale: Locale, site: LocaleSite): string {
  if (!/^\/(?!\/)/.test(href)) return href;
  const prefix = /^\/([a-z]{2})(?=[/?#]|$)/.exec(href)?.[1];
  if (prefix && (site.enabledLocales as readonly string[]).includes(prefix)) return href;
  return localizePath(href, locale, site);
}

/** Menu siap tampil untuk tema (href sudah sesuai bahasa). */
export async function loadSiteNavigation(
  scope: SiteScope,
  locale: Locale,
  site: LocaleSite,
): Promise<SiteNavigation> {
  const menus = await getNavigation(scope, locale);
  const resolve = (item: NavItem): SiteNavItem => ({
    label: item.label,
    href: localizeNavHref(item.href, locale, site),
    children: (item.children ?? []).map(resolve),
  });
  return { header: menus.header.map(resolve), footer: menus.footer.map(resolve) };
}

/** Item menu yang mewakili halaman saat ini (untuk `aria-current`). */
export function isCurrentNavHref(href: string, currentPath: string): boolean {
  if (!href.startsWith('/')) return false;
  const path = href.replace(/[?#].*$/, '');
  const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
  return norm(path) === norm(currentPath);
}
