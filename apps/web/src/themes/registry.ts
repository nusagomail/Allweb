/**
 * Registry tema statis: slug → modul (BLUEPRINT §4). Statis supaya bundler hanya
 * memasukkan tema yang terdaftar dan tidak ada import dinamis dari data database.
 * Slug tak dikenal → fallback ke `_base`. Blok/template yang tidak disediakan tema →
 * komponen `_base`.
 */
import type { ThemeConfig } from '@allweb/core';
import { blocks as baseBlocks, type BlockComponents } from '@allweb/theme-base/blocks';
import BaseLayout from '@allweb/theme-base/layouts/BaseLayout.astro';
import { templates as baseTemplates, type Templates } from '@allweb/theme-base/templates';
import baseConfig from '@allweb/theme-base/theme.config';
import { blocks as kodeBlocks } from '@allweb/theme-kode/blocks';
import KodeLayout from '@allweb/theme-kode/layouts/KodeLayout.astro';
import kodeConfig from '@allweb/theme-kode/theme.config';
import { blocks as samudraBlocks } from '@allweb/theme-samudra/blocks';
import SamudraLayout from '@allweb/theme-samudra/layouts/SamudraLayout.astro';
import samudraConfig from '@allweb/theme-samudra/theme.config';
import { blocks as bajaBlocks } from '@allweb/theme-baja/blocks';
import BajaLayout from '@allweb/theme-baja/layouts/BajaLayout.astro';
import bajaConfig from '@allweb/theme-baja/theme.config';
import { blocks as torsiBlocks } from '@allweb/theme-torsi/blocks';
import TorsiLayout from '@allweb/theme-torsi/layouts/TorsiLayout.astro';
import torsiConfig from '@allweb/theme-torsi/theme.config';

export interface ThemeModule {
  config: ThemeConfig;
  Layout: typeof BaseLayout;
  /** Lengkap: blok milik tema + fallback `_base`. */
  blocks: BlockComponents;
  /** Lengkap: template milik tema + fallback `_base`. */
  templates: Templates;
}

interface ThemeDefinition {
  config: ThemeConfig;
  Layout?: typeof BaseLayout;
  blocks?: Partial<BlockComponents>;
  templates?: Partial<Templates>;
}

const define = (theme: ThemeDefinition): ThemeModule => ({
  config: theme.config,
  Layout: theme.Layout ?? BaseLayout,
  blocks: { ...baseBlocks, ...theme.blocks },
  templates: { ...baseTemplates, ...theme.templates },
});

const base = define({ config: baseConfig });

export const THEMES: Readonly<Record<string, ThemeModule>> = {
  _base: base,
  samudra: define({ config: samudraConfig, Layout: SamudraLayout, blocks: samudraBlocks }),
  kode: define({ config: kodeConfig, Layout: KodeLayout, blocks: kodeBlocks }),
  torsi: define({ config: torsiConfig, Layout: TorsiLayout, blocks: torsiBlocks }),
  baja: define({ config: bajaConfig, Layout: BajaLayout, blocks: bajaBlocks }),
};

export function getTheme(slug: string): ThemeModule {
  return Object.hasOwn(THEMES, slug) ? (THEMES[slug] ?? base) : base;
}
