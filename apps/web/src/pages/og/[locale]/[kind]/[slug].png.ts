/** Gambar OG halaman (`page/<slug>`) dan artikel (`post/<slug>`): hanya konten yang tampil publik. */
import { env } from 'cloudflare:workers';

import { createTranslator, getPage } from '@allweb/core';
import { createDb, forSite, localeSchema } from '@allweb/db';
import { getPost } from '@allweb/module-blog';
import type { APIRoute } from 'astro';

import { ogResponse } from '../../../../lib/og';
import { ogColors, ogHost } from '../../../../lib/og-theme';

export const GET: APIRoute = ({ locals, params, request, url }) => {
  const { site, contentVersion } = locals;
  return ogResponse(request, {
    version: contentVersion,
    build: async () => {
      const locale = localeSchema.safeParse(params['locale']);
      const slug = params['slug'] ?? '';
      if (!locale.success || !site.enabledLocales.includes(locale.data)) return null;
      if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
      const scope = forSite(createDb(env.DB), site.id);
      const now = new Date();
      const common = { siteName: site.name, host: ogHost(site, url), colors: ogColors(site) };

      if (params['kind'] === 'page') {
        const page = await getPage(scope, { slug, locale: locale.data, now });
        return page ? { ...common, title: page.title } : null;
      }
      if (params['kind'] === 'post' && site.modules['blog'] === true) {
        const post = await getPost(scope, { slug, locale: locale.data, now });
        if (!post) return null;
        const eyebrow = post.categories[0]?.name ?? createTranslator(locale.data)('blog.title');
        return { ...common, title: post.title, eyebrow };
      }
      return null;
    },
  });
};
