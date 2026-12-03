/**
 * Registry tema statis: slug → modul (BLUEPRINT §4). Statis supaya bundler hanya
 * memasukkan tema yang terdaftar dan tidak ada import dinamis dari data database.
 * Slug tak dikenal → fallback ke `_base`.
 */
import type { ThemeConfig } from '@allweb/core';
import baseConfig from '@allweb/theme-base/theme.config';
import BaseLayout from '@allweb/theme-base/layouts/BaseLayout.astro';

export interface ThemeModule {
  config: ThemeConfig;
  Layout: typeof BaseLayout;
}

const base: ThemeModule = { config: baseConfig, Layout: BaseLayout };

export const THEMES: Readonly<Record<string, ThemeModule>> = {
  _base: base,
};

export function getTheme(slug: string): ThemeModule {
  return Object.hasOwn(THEMES, slug) ? (THEMES[slug] ?? base) : base;
}
