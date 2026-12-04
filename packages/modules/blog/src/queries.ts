/**
 * Query blog publik. Semua lewat `forSite` (selalu ter-scope situs).
 * Artikel tampil bila: status `published`, `published_at` ≤ sekarang, dan punya
 * terjemahan di bahasa yang diminta.
 */
import { richTextSchema, type RichTextDocument } from '@allweb/blocks';
import {
  authorLinksSchema,
  authors,
  categories,
  postCategories,
  postTags,
  postTranslations,
  posts,
  tags,
  type Locale,
  type LocalizedText,
  type Post,
  type SiteScope,
} from '@allweb/db';
import { and, asc, desc, eq, gt, inArray, isNotNull, lte, sql, type SQL } from 'drizzle-orm';

export interface Term {
  id: string;
  slug: string;
  name: string;
}

export interface PostListItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  coverMediaId: string | null;
  publishedAt: Date;
}

export interface PostDetail extends PostListItem {
  /** Perubahan terakhir artikel atau terjemahan ini. */
  updatedAt: Date;
  content: RichTextDocument;
  seoTitle: string | null;
  seoDescription: string | null;
  faq: { question: string; answer: string }[];
  author: {
    name: string;
    bio: string | null;
    avatarMediaId: string | null;
    /** Profil penulis (situs pribadi, LinkedIn, dll.); hanya yang valid. */
    links: { label: string; url: string }[];
  } | null;
  categories: Term[];
  tags: Term[];
  /** Bahasa yang punya terjemahan artikel ini (untuk pemilih bahasa). */
  locales: Locale[];
}

/** Nama term dalam bahasa ini, jatuh ke bahasa lain yang tersedia, lalu slug. */
export function localized(text: LocalizedText, locale: Locale, fallback: string): string {
  return text[locale] ?? Object.values(text).find((v) => typeof v === 'string' && v) ?? fallback;
}

function visible(locale: Locale, now: Date): SQL {
  const where = and(
    eq(posts.status, 'published'),
    isNotNull(posts.publishedAt),
    lte(posts.publishedAt, now),
    sql`exists (select 1 from ${postTranslations} where ${postTranslations.postId} = ${posts.id} and ${postTranslations.siteId} = ${posts.siteId} and ${postTranslations.locale} = ${locale})`,
  );
  if (!where) throw new Error('unreachable');
  return where;
}

function inCategory(categoryId: string): SQL {
  return sql`exists (select 1 from ${postCategories} where ${postCategories.postId} = ${posts.id} and ${postCategories.siteId} = ${posts.siteId} and ${postCategories.categoryId} = ${categoryId})`;
}
function inTag(tagId: string): SQL {
  return sql`exists (select 1 from ${postTags} where ${postTags.postId} = ${posts.id} and ${postTags.siteId} = ${posts.siteId} and ${postTags.tagId} = ${tagId})`;
}

export interface ListOptions {
  locale: Locale;
  now: Date;
  limit: number;
  offset?: number;
  categoryId?: string | undefined;
  tagId?: string | undefined;
}

export async function listPosts(
  scope: SiteScope,
  opts: ListOptions,
): Promise<{ items: PostListItem[]; total: number }> {
  const where = and(
    visible(opts.locale, opts.now),
    opts.categoryId ? inCategory(opts.categoryId) : undefined,
    opts.tagId ? inTag(opts.tagId) : undefined,
  );
  const [rows, total] = await Promise.all([
    scope.findMany(posts, where, {
      orderBy: [desc(posts.publishedAt), desc(posts.id)],
      limit: opts.limit,
      offset: opts.offset ?? 0,
    }),
    scope.count(posts, where),
  ]);
  if (rows.length === 0) return { items: [], total };

  const translations = await scope.findMany(
    postTranslations,
    and(
      inArray(
        postTranslations.postId,
        rows.map((r) => r.id),
      ),
      eq(postTranslations.locale, opts.locale),
    ),
  );
  const byPost = new Map(translations.map((t) => [t.postId, t]));
  const items = rows.flatMap((row) => {
    const tr = byPost.get(row.id);
    if (!tr || !row.publishedAt) return [];
    return [
      {
        id: row.id,
        slug: row.slug,
        title: tr.title,
        excerpt: tr.excerpt,
        coverMediaId: row.coverMediaId,
        publishedAt: row.publishedAt,
      },
    ];
  });
  return { items, total };
}

async function termsFor(
  scope: SiteScope,
  kind: 'category' | 'tag',
  postId: string,
  locale: Locale,
): Promise<Term[]> {
  const links =
    kind === 'category'
      ? (await scope.findMany(postCategories, eq(postCategories.postId, postId))).map(
          (l) => l.categoryId,
        )
      : (await scope.findMany(postTags, eq(postTags.postId, postId))).map((l) => l.tagId);
  if (links.length === 0) return [];
  const table = kind === 'category' ? categories : tags;
  const rows = await scope.findMany(table, inArray(table.id, links), { orderBy: asc(table.slug) });
  return rows.map((r) => ({ id: r.id, slug: r.slug, name: localized(r.name, locale, r.slug) }));
}

/** Tautan penulis dari database divalidasi ulang; yang rusak dibuang, bukan error. */
function authorLinks(raw: unknown): { label: string; url: string }[] {
  const parsed = authorLinksSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export async function getPost(
  scope: SiteScope,
  opts: { slug: string; locale: Locale; now: Date },
): Promise<PostDetail | null> {
  const row = await scope.findFirst(
    posts,
    and(eq(posts.slug, opts.slug), visible(opts.locale, opts.now)),
  );
  if (!row?.publishedAt) return null;

  const translations = await scope.findMany(postTranslations, eq(postTranslations.postId, row.id));
  const tr = translations.find((t) => t.locale === opts.locale);
  if (!tr) return null;
  return buildPostDetail(scope, {
    post: row,
    publishedAt: row.publishedAt,
    source: tr,
    locale: opts.locale,
    locales: translations.map((t) => t.locale),
  });
}

/** Isi satu bahasa artikel: terjemahan terbit atau draf (pratinjau, ADR 0016). */
export interface PostSource {
  title: string;
  excerpt: string | null;
  content: unknown;
  seoTitle: string | null;
  seoDescription: string | null;
  faq: { question: string; answer: string }[];
  updatedAt: Date;
}

/** Lengkapi artikel dengan penulis, kategori, dan tag (dipakai halaman publik & pratinjau). */
export async function buildPostDetail(
  scope: SiteScope,
  opts: { post: Post; publishedAt: Date; source: PostSource; locale: Locale; locales: Locale[] },
): Promise<PostDetail> {
  const { post: row, source: tr, locale } = opts;
  const [author, cats, tagList] = await Promise.all([
    row.authorId ? scope.findFirst(authors, eq(authors.id, row.authorId)) : null,
    termsFor(scope, 'category', row.id, locale),
    termsFor(scope, 'tag', row.id, locale),
  ]);

  // Konten tidak valid tidak boleh menjatuhkan halaman: tampilkan kosong.
  const content = richTextSchema.safeParse(tr.content);

  return {
    id: row.id,
    slug: row.slug,
    title: tr.title,
    excerpt: tr.excerpt,
    coverMediaId: row.coverMediaId,
    publishedAt: opts.publishedAt,
    updatedAt: new Date(Math.max(row.updatedAt.getTime(), tr.updatedAt.getTime())),
    content: content.success ? content.data : { type: 'doc', content: [] },
    seoTitle: tr.seoTitle,
    seoDescription: tr.seoDescription,
    faq: tr.faq,
    author: author
      ? {
          name: author.name,
          bio: author.bio[locale] ?? null,
          avatarMediaId: author.avatarMediaId,
          links: authorLinks(author.links),
        }
      : null,
    categories: cats,
    tags: tagList,
    locales: opts.locales,
  };
}

export async function findTerm(
  scope: SiteScope,
  kind: 'category' | 'tag',
  slug: string,
  locale: Locale,
): Promise<Term | null> {
  const table = kind === 'category' ? categories : tags;
  const row = await scope.findFirst(table, eq(table.slug, slug));
  return row ? { id: row.id, slug: row.slug, name: localized(row.name, locale, row.slug) } : null;
}

export interface SitemapPost {
  slug: string;
  updatedAt: Date;
  locales: Locale[];
}

/** Semua artikel yang sudah terbit (untuk sitemap), dengan bahasa yang tersedia. */
export async function listPostsForSitemap(scope: SiteScope, now: Date): Promise<SitemapPost[]> {
  const where = and(
    eq(posts.status, 'published'),
    isNotNull(posts.publishedAt),
    lte(posts.publishedAt, now),
  );
  const rows = await scope.findMany(posts, where, { orderBy: desc(posts.publishedAt) });
  if (rows.length === 0) return [];
  const translations = await scope.findMany(
    postTranslations,
    inArray(
      postTranslations.postId,
      rows.map((r) => r.id),
    ),
  );
  return rows.flatMap((row) => {
    const trs = translations.filter((t) => t.postId === row.id);
    if (trs.length === 0) return [];
    const updated = Math.max(row.updatedAt.getTime(), ...trs.map((t) => t.updatedAt.getTime()));
    return [{ slug: row.slug, updatedAt: new Date(updated), locales: trs.map((t) => t.locale) }];
  });
}

/** Waktu terbit artikel terjadwal berikutnya (untuk umur edge cache, ADR 0013). */
export async function nextScheduledPost(scope: SiteScope, now: Date): Promise<Date | null> {
  const [next] = await scope.findMany(
    posts,
    and(eq(posts.status, 'published'), gt(posts.publishedAt, now)),
    { orderBy: asc(posts.publishedAt), limit: 1 },
  );
  return next?.publishedAt ?? null;
}
