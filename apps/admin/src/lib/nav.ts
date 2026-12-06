/**
 * Menu per situs (BLUEPRINT §12). Item tanpa `href` belum dibuat; ditampilkan dengan
 * label "segera" supaya pemilik tahu urutannya (WORKPLAN Fase 1 tugas 15).
 */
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
}

export const SITE_NAV: readonly SiteNavItem[] = [
  { key: 'overview', label: 'Ringkasan', sub: '' },
  { key: 'pages', label: 'Halaman', sub: 'pages' },
  { key: 'blog', label: 'Blog', sub: 'blog' },
  { key: 'shop', label: 'Toko', sub: 'shop' },
  { key: 'media', label: 'Media', sub: 'media' },
  { key: 'navigation', label: 'Navigasi', sub: 'navigation' },
  { key: 'redirects', label: 'Redirect', sub: 'redirects' },
  { key: 'inbox', label: 'Pesan masuk', sub: 'inbox' },
  { key: 'chat', label: 'Live chat', sub: 'chat' },
  { key: 'ai', label: 'AI', sub: 'ai' },
  { key: 'domains', label: 'Domain', sub: 'domains' },
  { key: 'settings', label: 'Pengaturan', sub: 'settings' },
  { key: 'activity', label: 'Aktivitas', sub: 'activity' },
];
