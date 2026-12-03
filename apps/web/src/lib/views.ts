/**
 * Menentukan apa yang ditampilkan untuk sebuah path (halaman, blog, atau 404) dan
 * menyiapkan semua datanya SEBELUM render (status HTTP harus diketahui lebih dulu).
 * Logika data ada di packages; file ini hanya merangkai.
 */
import {
  collectMediaIds,
  isContactFormStatus,
  parseBlocks,
  resolveImage,
  richTextToHtml,
  type Block,
  type BlockContext,
  type ContactFormContext,
  type PostSummary,
  type ResolvedImage,
} from '@allweb/blocks';
import {
  createTranslator,
  getPage,
  loadMedia,
  localizePath,
  pageSlugFromPath,
  type BlogListView,
  type Locale,
  type PostView,
  type ResolvedSite,
} from '@allweb/core';
import { createDb, forSite, type SiteScope } from '@allweb/db';
import {
  POSTS_PER_PAGE,
  blogPath,
  findTerm,
  getPost,
  listPosts,
  matchBlogRoute,
  type BlogRoute,
  type PostListItem,
} from '@allweb/module-blog';

export type View =
  | {
      kind: 'page';
      /** Judul dokumen (<title>). */
      title: string;
      /** Judul halaman (<h1> bila blok pertama bukan hero). */
      heading: string;
      blocks: Block[];
      ctx: BlockContext;
      locales: Locale[];
    }
  | { kind: 'blogList'; title: string; view: BlogListView }
  | { kind: 'post'; title: string; post: PostView; locales: Locale[] }
  | { kind: 'notFound' };

interface Request {
  db: D1Database;
  site: ResolvedSite;
  locale: Locale;
  path: string;
  now: Date;
  /** URL request lengkap (path asli + query hasil form kontak). */
  url: URL;
  /** Site key Turnstile publik; `null` = form kontak belum dikonfigurasi. */
  turnstileSiteKey: string | null;
}

const NOT_FOUND: View = { kind: 'notFound' };

export async function resolveView(req: Request): Promise<View> {
  const scope = forSite(createDb(req.db), req.site.id);
  const blogEnabled = req.site.modules['blog'] === true;
  const route = blogEnabled ? matchBlogRoute(req.path) : null;
  if (route)
    return route.kind === 'post' ? postView(scope, req, route.slug) : blogList(scope, req, route);

  const slug = pageSlugFromPath(req.path);
  if (!slug) return NOT_FOUND;
  const page = await getPage(scope, { slug, locale: req.locale, now: req.now });
  if (!page) return NOT_FOUND;

  const { blocks, issues } = parseBlocks(page.blocks);
  if (issues.length > 0) {
    console.warn(
      JSON.stringify({
        msg: 'blok tidak valid dilewati',
        site: req.site.id,
        page: page.id,
        issues,
      }),
    );
  }
  const ctx = await blockContext(scope, req, blocks, blogEnabled);
  return {
    kind: 'page',
    title: page.seoTitle ?? (slug === 'home' ? req.site.name : `${page.title} | ${req.site.name}`),
    heading: page.title,
    blocks,
    ctx,
    locales: page.locales,
  };
}

const href = (req: Request, path: string) => localizePath(path, req.locale, req.site);

async function blockContext(
  scope: SiteScope,
  req: Request,
  blocks: Block[],
  blogEnabled: boolean,
): Promise<BlockContext> {
  const lists = blocks.filter((b) => b.type === 'post_list');
  const [media, postEntries] = await Promise.all([
    loadMedia(scope, collectMediaIds(blocks), req.locale),
    Promise.all(
      lists.map(async (block): Promise<[string, PostSummary[]]> => {
        if (!blogEnabled) return [block.id, []];
        const category = block.data.category
          ? await findTerm(scope, 'category', block.data.category, req.locale)
          : null;
        if (block.data.category && !category) return [block.id, []];
        const { items } = await listPosts(scope, {
          locale: req.locale,
          now: req.now,
          limit: block.data.limit,
          categoryId: category?.id,
        });
        return [
          block.id,
          items.map((p) => ({
            title: p.title,
            href: href(req, blogPath({ kind: 'post', slug: p.slug })),
            excerpt: p.excerpt ?? undefined,
            publishedAt: p.publishedAt.toISOString().slice(0, 10),
          })),
        ];
      }),
    ),
  ]);
  return {
    media,
    posts: new Map(postEntries),
    contact: blocks.some((b) => b.type === 'contact_form') ? contactContext(req) : undefined,
  };
}

function contactContext(req: Request): ContactFormContext {
  const status = req.url.searchParams.get('contact');
  const formId = req.url.searchParams.get('form');
  return {
    siteKey: req.turnstileSiteKey,
    returnTo: req.url.pathname,
    result: formId && isContactFormStatus(status) ? { formId, status } : null,
  };
}

function image(
  media: Map<
    string,
    { url: string; width?: number | undefined; height?: number | undefined; alt: string }
  >,
  id: string | null,
): ResolvedImage | undefined {
  return id ? resolveImage({ mediaId: id }, { media, posts: new Map() }) : undefined;
}

async function blogList(
  scope: SiteScope,
  req: Request,
  route: Exclude<BlogRoute, { kind: 'post' }>,
): Promise<View> {
  const t = createTranslator(req.locale);
  let heading = t('blog.title');
  let filter: { categoryId?: string; tagId?: string } = {};
  if (route.kind !== 'index') {
    const term = await findTerm(scope, route.kind, route.slug, req.locale);
    if (!term) return NOT_FOUND;
    heading = t(route.kind === 'category' ? 'blog.category' : 'blog.tag', { name: term.name });
    filter = route.kind === 'category' ? { categoryId: term.id } : { tagId: term.id };
  }

  const { items, total } = await listPosts(scope, {
    locale: req.locale,
    now: req.now,
    limit: POSTS_PER_PAGE,
    offset: (route.page - 1) * POSTS_PER_PAGE,
    ...filter,
  });
  const totalPages = Math.max(1, Math.ceil(total / POSTS_PER_PAGE));
  if (route.page > totalPages) return NOT_FOUND;

  const media = await loadMedia(
    scope,
    items.flatMap((p) => (p.coverMediaId ? [p.coverMediaId] : [])),
    req.locale,
  );
  const at = (page: number) => href(req, blogPath({ ...route, page }));
  const card = (p: PostListItem) => ({
    title: p.title,
    href: href(req, blogPath({ kind: 'post', slug: p.slug })),
    excerpt: p.excerpt,
    publishedAt: p.publishedAt,
    cover: image(media, p.coverMediaId),
  });
  return {
    kind: 'blogList',
    title: `${heading}${route.page > 1 ? ` (${t('pagination.status', { page: route.page, total: totalPages })})` : ''} | ${req.site.name}`,
    view: {
      heading,
      posts: items.map(card),
      pagination: {
        page: route.page,
        totalPages,
        prevHref: route.page > 1 ? at(route.page - 1) : undefined,
        nextHref: route.page < totalPages ? at(route.page + 1) : undefined,
      },
    },
  };
}

async function postView(scope: SiteScope, req: Request, slug: string): Promise<View> {
  const post = await getPost(scope, { slug, locale: req.locale, now: req.now });
  if (!post) return NOT_FOUND;
  const media = await loadMedia(
    scope,
    [post.coverMediaId, post.author?.avatarMediaId ?? null].flatMap((id) => (id ? [id] : [])),
    req.locale,
  );
  const faq =
    post.faq.length > 0
      ? parseBlocks([{ id: 'faq', type: 'faq', v: 1, data: { items: post.faq } }]).blocks
      : [];
  return {
    kind: 'post',
    title: `${post.seoTitle ?? post.title} | ${req.site.name}`,
    locales: post.locales,
    post: {
      title: post.title,
      excerpt: post.excerpt,
      publishedAt: post.publishedAt,
      cover: image(media, post.coverMediaId),
      html: richTextToHtml(post.content),
      author: post.author
        ? {
            name: post.author.name,
            bio: post.author.bio,
            avatar: image(media, post.author.avatarMediaId),
          }
        : undefined,
      categories: post.categories.map((c) => ({
        name: c.name,
        href: href(req, blogPath({ kind: 'category', slug: c.slug, page: 1 })),
      })),
      tags: post.tags.map((tag) => ({
        name: tag.name,
        href: href(req, blogPath({ kind: 'tag', slug: tag.slug, page: 1 })),
      })),
      faq,
      blogHref: href(req, blogPath({ kind: 'index', page: 1 })),
    },
  };
}
