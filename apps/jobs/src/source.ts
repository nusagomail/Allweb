/**
 * Muat isi konten yang TAMPIL PUBLIK untuk di-index: aturan tampil sama persis dengan situs
 * (`getPage` / `getPost`), jadi draf dan artikel terjadwal tidak pernah masuk index.
 */
import { getPage, localizePath, pagePath, type Locale } from '@allweb/core';
import { forSite, pages, posts, type Db, type Site } from '@allweb/db';
import { blocksText, docText, type IndexDoc, type IndexJob } from '@allweb/module-ai';
import { blogPath, getPost } from '@allweb/module-blog';
import { parseBlocks } from '@allweb/blocks';
import { eq } from 'drizzle-orm';

export type ContentState =
  | { kind: 'missing' }
  /** Artikel terbit tapi jadwalnya belum tiba. */
  | { kind: 'scheduled'; at: Date }
  | { kind: 'present'; load: (locale: Locale) => Promise<IndexDoc | null> };

export async function contentSource(
  db: Db,
  site: Site,
  job: IndexJob,
  now: Date,
): Promise<ContentState> {
  const scope = forSite(db, site.id);
  const localeSite = {
    defaultLocale: site.defaultLocale as Locale,
    enabledLocales: site.enabledLocales as Locale[],
  };
  if (job.kind === 'page') {
    const row = await scope.findFirst(pages, eq(pages.id, job.id));
    if (!row) return { kind: 'missing' };
    return {
      kind: 'present',
      async load(locale) {
        const page = await getPage(scope, { slug: row.slug, locale, now });
        if (!page) return null;
        const { blocks } = parseBlocks(page.blocks);
        const description = page.seoDescription ?? '';
        return {
          title: page.title,
          path: localizePath(pagePath(page.slug), locale, localeSite),
          text: [description, blocksText(blocks)].filter((t) => t !== '').join('\n'),
        };
      },
    };
  }
  // Artikel hanya tampil bila modul blog situs menyala.
  if (site.modules['blog'] !== true) return { kind: 'missing' };
  const row = await scope.findFirst(posts, eq(posts.id, job.id));
  if (!row) return { kind: 'missing' };
  if (row.status === 'published' && row.publishedAt && row.publishedAt > now) {
    return { kind: 'scheduled', at: row.publishedAt };
  }
  return {
    kind: 'present',
    async load(locale) {
      const post = await getPost(scope, { slug: row.slug, locale, now });
      if (!post) return null;
      const faq = post.faq.map((f) => `${f.question}\n${f.answer}`).join('\n');
      return {
        title: post.title,
        path: localizePath(blogPath({ kind: 'post', slug: post.slug }), locale, localeSite),
        text: [post.excerpt ?? '', docText(post.content), faq].filter((t) => t !== '').join('\n'),
      };
    },
  };
}
