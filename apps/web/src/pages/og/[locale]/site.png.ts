/** Gambar OG situs (beranda & daftar blog). */
import { readSeoSettings } from '@allweb/core';
import { localeSchema } from '@allweb/db';
import type { APIRoute } from 'astro';

import { ogColors, ogHost } from '../../../lib/og-theme';
import { ogResponse } from '../../../lib/og';

export const GET: APIRoute = ({ locals, params, request, url }) => {
  const { site, contentVersion } = locals;
  return ogResponse(request, {
    version: contentVersion,
    build: () => {
      const locale = localeSchema.safeParse(params['locale']);
      if (!locale.success || !site.enabledLocales.includes(locale.data)) {
        return Promise.resolve(null);
      }
      const description = readSeoSettings(site.settings).description?.[locale.data];
      return Promise.resolve({
        title: description ?? site.name,
        siteName: site.name,
        host: ogHost(site, url),
        colors: ogColors(site),
      });
    },
  });
};
