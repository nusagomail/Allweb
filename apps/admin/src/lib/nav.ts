/**
 * Menu per situs (BLUEPRINT §12), dikelompokkan supaya mudah dipindai (ADR 0041).
 * Item tanpa `sub` belum dibuat; ditampilkan dengan label "segera".
 */
import type { IconName } from './icons';

export type SiteNavKey =
  | 'overview'
  | 'pages'
  | 'blog'
  | 'shop'
  | 'media'
  | 'navigation'
  | 'redirects'
  | 'inbox'
  | 'chat'
  | 'ai'
  | 'domains'
  | 'settings'
  | 'activity';

export interface SiteNavItem {
  key: SiteNavKey;
  label: string;
  /** Sub-path di bawah `/sites/<slug>/`; `null` = belum tersedia. */
  sub: string | null;
  icon: IconName;
}

export interface SiteNavGroup {
  /** Judul kelompok; `null` = tanpa judul (item paling atas). */
  title: string | null;
  items: readonly SiteNavItem[];
}

export const SITE_NAV_GROUPS: readonly SiteNavGroup[] = [
  { title: null, items: [{ key: 'overview', label: 'Ringkasan', sub: '', icon: 'home' }] },
  {
    title: 'Konten',
    items: [
      { key: 'pages', label: 'Halaman', sub: 'pages', icon: 'file' },
      { key: 'blog', label: 'Blog', sub: 'blog', icon: 'pen' },
      { key: 'media', label: 'Media', sub: 'media', icon: 'image' },
      { key: 'navigation', label: 'Navigasi', sub: 'navigation', icon: 'menu' },
    ],
  },
  {
    title: 'Jualan & pesan',
    items: [
      { key: 'shop', label: 'Toko', sub: 'shop', icon: 'bag' },
      { key: 'inbox', label: 'Pesan masuk', sub: 'inbox', icon: 'inbox' },
      { key: 'chat', label: 'Live chat', sub: 'chat', icon: 'chat' },
    ],
  },
  {
    title: 'Situs',
    items: [
      { key: 'domains', label: 'Domain', sub: 'domains', icon: 'globe' },
      { key: 'redirects', label: 'Redirect', sub: 'redirects', icon: 'redirect' },
      { key: 'ai', label: 'AI', sub: 'ai', icon: 'spark' },
      { key: 'settings', label: 'Pengaturan', sub: 'settings', icon: 'gear' },
      { key: 'activity', label: 'Aktivitas', sub: 'activity', icon: 'clock' },
    ],
  },
];

/** Semua item menu situs, urut tampil. */
export const SITE_NAV: readonly SiteNavItem[] = SITE_NAV_GROUPS.flatMap((g) => g.items);
