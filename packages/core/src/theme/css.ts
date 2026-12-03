/**
 * Token tema → CSS (ADR 0002): default mengikuti `prefers-color-scheme`;
 * `<html data-theme="light|dark">` (pilihan manual) selalu menang.
 */
import { COLOR_TOKEN_NAMES, type ColorTokens, type ThemeConfig } from './contract';

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function colorVars(colors: ColorTokens): string {
  return COLOR_TOKEN_NAMES.map((name) => `--color-${kebab(name)}:${colors[name]};`).join('');
}

export function themeCss(theme: ThemeConfig): string {
  const { light, dark } = theme.colors;
  const base =
    `--font-body:${theme.fonts.body};--font-heading:${theme.fonts.heading};` +
    `--font-mono:${theme.fonts.mono};--radius:${theme.radius};--content-width:${theme.contentWidth};`;
  return [
    `:root{color-scheme:light;${colorVars(light)}${base}}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;${colorVars(dark)}}}`,
    `:root[data-theme=dark]{color-scheme:dark;${colorVars(dark)}}`,
  ].join('');
}
