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

/**
 * Bagian berwarna khusus di CSS tema (mis. pita Samudra, panel ajakan Kode) menimpa token warna
 * dalam scope elemen. Setiap selector yang menimpa token wajib mengisi SEMUA token dan memenuhi
 * kontras yang sama. Nilai terakhir menang (mis. blok @supports light-dark).
 */
describe('warna bagian khusus di CSS tema (styles/theme.css)', () => {
  const kebab = (name: string) => name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
  const themeDirs = Object.keys(THEMES).filter((slug) => slug !== '_base');

  for (const slug of themeDirs) {
    let css: string;
    try {
      css = readFileSync(
        new URL(`../../../themes/${slug}/styles/theme.css`, import.meta.url),
        'utf8',
      );
    } catch {
      continue;
    }
    const groups = new Map<string, string>();
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = m[2] ?? '';
      if (!/--color-[a-z-]+\s*:/.test(body)) continue;
      const selector = (m[1] ?? '').trim();
      groups.set(selector, (groups.get(selector) ?? '') + body);
    }
    for (const [selector, body] of groups) {
      for (const [scheme, pick] of [
        ['light', 0],
        ['dark', 1],
      ] as const) {
        it(`${slug} \`${selector}\` (${scheme}): semua token ada & kontras WCAG AA`, () => {
          const out: Record<string, string> = {};
          for (const name of COLOR_TOKEN_NAMES) {
            const re = new RegExp(
              `--color-${kebab(name)}:\\s*(?:light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)|(#[0-9a-f]{6}))`,
              'gi',
            );
            for (const v of body.matchAll(re)) out[name] = v[3] ?? v[1 + pick] ?? '';
          }
          const c = out as unknown as ColorTokens;
          for (const name of COLOR_TOKEN_NAMES) expect(c[name]).toMatch(/^#[0-9a-f]{6}$/i);
          expectAccessible(c);
        });
      }
    }
  }
});
