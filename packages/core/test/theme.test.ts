import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  COLOR_MODE_INIT_SCRIPT,
  COLOR_MODE_INIT_SCRIPT_HASH,
  contrastRatio,
  defineTheme,
  themeCss,
} from '../src/theme';

const colors = {
  bg: '#ffffff',
  surface: '#f5f5f5',
  text: '#111111',
  muted: '#555555',
  primary: '#1d4ed8',
  onPrimary: '#ffffff',
  border: '#dddddd',
  focus: '#2563eb',
} as const;

const theme = defineTheme({
  slug: 'uji',
  name: 'Uji',
  description: 'Tema uji',
  colors: { light: colors, dark: { ...colors, bg: '#000000', text: '#eeeeee' } },
  fonts: { body: 'system-ui', heading: 'system-ui', mono: 'monospace' },
  radius: '0.5rem',
  contentWidth: '72rem',
});

describe('themeCss', () => {
  const css = themeCss(theme);

  it('light default, dark via media query kecuali dipaksa light, dan dark manual', () => {
    expect(css).toContain(':root{color-scheme:light;--color-bg:#ffffff;');
    expect(css).toContain(
      '@media (prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;--color-bg:#000000;',
    );
    expect(css).toContain(':root[data-theme=dark]{color-scheme:dark;--color-bg:#000000;');
  });

  it('nama token kebab-case dan token non-warna ada', () => {
    expect(css).toContain('--color-on-primary:#ffffff;');
    expect(css).toContain('--radius:0.5rem;');
    expect(css).toContain('--content-width:72rem;');
    expect(css).not.toMatch(/[<>]/);
  });
});

describe('contrastRatio', () => {
  it('hitam vs putih = 21, sama = 1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });
  it('menolak format selain #rrggbb', () => {
    expect(() => contrastRatio('red', '#ffffff')).toThrow();
  });
});

describe('skrip init mode warna', () => {
  it('hash CSP cocok dengan isi skrip', () => {
    const hash = createHash('sha256').update(COLOR_MODE_INIT_SCRIPT).digest('base64');
    expect(COLOR_MODE_INIT_SCRIPT_HASH).toBe(`'sha256-${hash}'`);
  });

  it('memasang data-theme dari cookie valid saja', () => {
    const run = (cookie: string) => {
      const attrs: Record<string, string> = {};
      const document = {
        cookie,
        documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) },
      };
      runInNewContext(COLOR_MODE_INIT_SCRIPT, { document });
      return attrs['data-theme'];
    };
    expect(run('a=1; theme=dark')).toBe('dark');
    expect(run('theme=light')).toBe('light');
    expect(run('theme=blue')).toBeUndefined();
    expect(run('xtheme=dark')).toBeUndefined();
    expect(run('')).toBeUndefined();
  });
});
