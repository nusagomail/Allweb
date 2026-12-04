import { COLOR_TOKEN_NAMES, contrastRatio, THEME_CATALOG } from '@allweb/core';
import { describe, expect, it } from 'vitest';

import { THEMES, getTheme } from '../src/themes/registry';

describe('registry tema', () => {
  it('katalog tema admin (core THEME_CATALOG) sama dengan registry', () => {
    expect(THEME_CATALOG.map((t) => t.slug).sort()).toEqual(Object.keys(THEMES).sort());
    for (const t of THEME_CATALOG) {
      expect(THEMES[t.slug]?.config.name).toBe(t.name);
      expect(THEMES[t.slug]?.config.description).toBe(t.description);
    }
  });

  it('slug tak dikenal → fallback _base', () => {
    expect(getTheme('tidak-ada').config.slug).toBe('_base');
    expect(getTheme('__proto__').config.slug).toBe('_base');
  });

  for (const [slug, { config }] of Object.entries(THEMES)) {
    describe(`tema ${slug}`, () => {
      it('slug registry = slug config', () => {
        expect(config.slug).toBe(slug);
      });

      for (const scheme of ['light', 'dark'] as const) {
        const c = config.colors[scheme];
        it(`${scheme}: semua token warna #rrggbb`, () => {
          for (const name of COLOR_TOKEN_NAMES) expect(c[name]).toMatch(/^#[0-9a-f]{6}$/i);
        });
        it(`${scheme}: kontras teks memenuhi WCAG AA (4.5:1)`, () => {
          expect(contrastRatio(c.text, c.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.text, c.surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.muted, c.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.muted, c.surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.primary, c.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.primary, c.surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
        });
        it(`${scheme}: cincin fokus terlihat (3:1)`, () => {
          expect(contrastRatio(c.focus, c.bg)).toBeGreaterThanOrEqual(3);
          expect(contrastRatio(c.focus, c.surface)).toBeGreaterThanOrEqual(3);
        });
      }
    });
  }
});
