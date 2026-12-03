/** Warna & domain untuk gambar OG, diambil dari tema situs (mode terang). */
import type { ResolvedSite } from '@allweb/core';
import type { OgColors } from '@allweb/core/og';

import { getTheme } from '../themes/registry';

export function ogColors(site: Pick<ResolvedSite, 'themeSlug'>): OgColors {
  const { light } = getTheme(site.themeSlug).config.colors;
  return { bg: light.bg, text: light.text, accent: light.primary, muted: light.muted };
}

export const ogHost = (site: Pick<ResolvedSite, 'primaryHostname'>, url: URL): string =>
  site.primaryHostname ?? url.hostname;
