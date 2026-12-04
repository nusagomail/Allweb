/**
 * Mode warna admin (BLUEPRINT §12). Berbeda dengan situs publik (ADR 0002), admin tidak
 * di-cache, jadi pilihan dibaca dari cookie di server dan langsung dirender di `<html>`:
 * tanpa skrip, tanpa flash. "Sistem" = ikuti `prefers-color-scheme`.
 */
export const ADMIN_THEMES = ['system', 'light', 'dark'] as const;
export type AdminTheme = (typeof ADMIN_THEMES)[number];

export const ADMIN_THEME_COOKIE = 'admin_theme';

export function parseAdminTheme(value: string | null | undefined): AdminTheme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export const THEME_LABELS: Record<AdminTheme, string> = {
  system: 'Sistem',
  light: 'Terang',
  dark: 'Gelap',
};
