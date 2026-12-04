import { readFileSync } from 'node:fs';

import { COLOR_TOKEN_NAMES, contrastRatio, THEME_CATALOG, type ColorTokens } from '@allweb/core';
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
        it(`${scheme}: kontras memenuhi WCAG AA`, () => {
          expectAccessible(c);
        });
      }
    });
  }
});

function expectAccessible(c: ColorTokens): void {
  // Teks 4.5:1, cincin fokus 3:1.
  for (const fg of [c.text, c.muted, c.primary]) {
    expect(contrastRatio(fg, c.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(fg, c.surface)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(c.focus, c.bg)).toBeGreaterThanOrEqual(3);
  expect(contrastRatio(c.focus, c.surface)).toBeGreaterThanOrEqual(3);
}

describe('tema samudra: warna pita (styles/theme.css)', () => {
  const css = readFileSync(
    new URL('../../../themes/samudra/styles/theme.css', import.meta.url),
    'utf8',
  );
  const kebab = (name: string) => name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
  // Nilai terakhir menang (blok @supports light-dark menimpa bg/surface).
  const tokens = (pick: 0 | 1): ColorTokens => {
    const out: Record<string, string> = {};
    for (const name of COLOR_TOKEN_NAMES) {
      const re = new RegExp(
        `--color-${kebab(name)}:\\s*(?:light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)|(#[0-9a-f]{6}))`,
        'gi',
      );
      for (const m of css.matchAll(re)) out[name] = m[3] ?? m[1 + pick] ?? '';
    }
    return out as unknown as ColorTokens;
  };

  for (const [scheme, pick] of [
    ['light', 0],
    ['dark', 1],
  ] as const) {
    it(`${scheme}: semua token pita ada dan kontras memenuhi WCAG AA`, () => {
      const c = tokens(pick);
      for (const name of COLOR_TOKEN_NAMES) expect(c[name]).toMatch(/^#[0-9a-f]{6}$/i);
      expectAccessible(c);
    });
  }
});
