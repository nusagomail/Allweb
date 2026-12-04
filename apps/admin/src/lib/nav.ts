/**
 * Menu per situs (BLUEPRINT §12). Item tanpa `href` belum dibuat; ditampilkan dengan
 * label "segera" supaya pemilik tahu urutannya (WORKPLAN Fase 1 tugas 13–15).
 */
export type SiteNavKey =
  | 'overview'
  | 'pages'
  | 'blog'
  | 'media'
  | 'navigation'
  | 'redirects'
  | 'inbox'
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
  { key: 'blog', label: 'Blog', sub: null },
  { key: 'media', label: 'Media', sub: null },
  { key: 'navigation', label: 'Navigasi', sub: null },
  { key: 'redirects', label: 'Redirect', sub: null },
  { key: 'inbox', label: 'Pesan masuk', sub: null },
  { key: 'settings', label: 'Pengaturan', sub: null },
  { key: 'activity', label: 'Aktivitas', sub: 'activity' },
];
