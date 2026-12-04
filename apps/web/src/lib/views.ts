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
  type ResolvedMedia,
} from '@allweb/blocks';
import {
  absoluteUrl,
  articleJsonLd,
  breadcrumbJsonLd,
  buildSeo,
  createTranslator,
  getPage,
  getPreviewPage,
  HOME_SLUG,
  loadMedia,
  localizePath,
  organizationJsonLd,
  pagePath,
  pageSlugFromPath,
  readSeoSettings,
  websiteJsonLd,
  type BlogListView,
  type Locale,
  type PostView,
  type PublishedPage,
  type ResolvedSite,
  type SeoImage,
  type SeoInput,
  type SeoMeta,
} from '@allweb/core';
import { createDb, forSite, type SiteScope } from '@allweb/db';
import {
  POSTS_PER_PAGE,
  blogPath,
  findTerm,
  getPost,
  getPreviewPost,
  listPosts,
  matchBlogRoute,
  type BlogRoute,
  type PostDetail,
  type PostListItem,
} from '@allweb/module-blog';

type JsonLd = Record<string, unknown>;

/** Data <head> yang sama untuk semua jenis tampilan. */
interface Head {
  seo: SeoMeta;
  jsonLd: JsonLd[];
}

export type View =
  | (Head & {
      kind: 'page';
      /** Judul halaman (<h1> bila blok pertama bukan hero). */
      heading: string;
      blocks: Block[];
      ctx: BlockContext;
      locales: Locale[];
    })
  | (Head & { kind: 'blogList'; view: BlogListView })
  | (Head & { kind: 'post'; post: PostView; locales: Locale[] })
  | (Head & { kind: 'notFound' });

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
  /** Origin kanonik (domain utama situs). */
  origin: string;
  /** `false` di staging/preview: semua halaman noindex. */
  indexable: boolean;
  /** Versi konten; dipakai sebagai penanda cache gambar OG otomatis. */
  contentVersion: number;
}

function notFound(req: Request): View {
  const t = createTranslator(req.locale);
  return {
    kind: 'notFound',
    jsonLd: [],
    seo: buildSeo({
      ...seoBase(req),
      title: `${t('notFound.title')} | ${req.site.name}`,
      indexable: false,
    }),
  };
}

/** Isian SEO yang sama untuk semua halaman situs ini. */
function seoBase(req: Request): Omit<SeoInput, 'title'> {
  return {
    site: req.site,
    locale: req.locale,
    path: req.path,
    origin: req.origin,
    indexable: req.indexable,
    fallbackDescription: readSeoSettings(req.site.settings).description?.[req.locale],
  };
}

/** Gambar OG otomatis (ADR 0010). `target` = `site` | `page/<slug>` | `post/<slug>`. */
function autoOgImage(req: Request, target: string, alt: string): SeoImage {
  return {
    url: absoluteUrl(req.origin, `/og/${req.locale}/${target}.png?v=${String(req.contentVersion)}`),
    width: 1200,
    height: 630,
    alt,
    type: 'image/png',
  };
}

/** Media sebagai gambar OG; SVG/tipe lain tidak didukung platform sosial → `undefined`. */
const DAY_MS = 24 * 60 * 60 * 1000;

const absoluteMediaUrl = (req: Request, media: ResolvedMedia | undefined) =>
  media ? absoluteUrl(req.origin, media.url) : undefined;

function mediaOgImage(req: Request, media: ResolvedMedia | undefined): SeoImage | undefined {
  if (!media?.mime || !/^image\/(png|jpeg|webp|gif)$/.test(media.mime)) return undefined;
  return {
    url: absoluteUrl(req.origin, media.url),
    width: media.width,
    height: media.height,
    alt: media.alt,
    type: media.mime,
  };
}

const crumbHome = (req: Request) => ({
  name: createTranslator(req.locale)('nav.home'),
  url: absoluteUrl(req.origin, localizePath('/', req.locale, req.site)),
});

export async function resolveView(req: Request): Promise<View> {
  const scope = forSite(createDb(req.db), req.site.id);
  const blogEnabled = req.site.modules['blog'] === true;
  const route = blogEnabled ? matchBlogRoute(req.path) : null;
  if (route)
    return route.kind === 'post' ? postView(scope, req, route.slug) : blogList(scope, req, route);

  const slug = pageSlugFromPath(req.path);
  if (!slug) return notFound(req);
  const page = await getPage(scope, { slug, locale: req.locale, now: req.now });
  if (!page) return notFound(req);
  return pageView(scope, req, page, blogEnabled);
}

/**
 * Pratinjau draf dari admin (ADR 0015): token → halaman + bahasa. Selalu noindex.
 * `null` = token salah/kedaluwarsa; pemanggil menjawab 404.
 */
export async function resolvePreviewView(
  req: Omit<Request, 'locale' | 'path'>,
  token: string,
): Promise<{ view: View; locale: Locale; path: string } | null> {
  const scope = forSite(createDb(req.db), req.site.id);
  const page = await getPreviewPage(scope, token, req.now);
  if (!page) {
    const post = await getPreviewPost(scope, token, req.now);
    if (!post) return null;
    const path = blogPath({ kind: 'post', slug: post.slug });
    return {
      view: await postDetailView(
        scope,
        { ...req, locale: post.locale, path, indexable: false },
        post,
      ),
      locale: post.locale,
      path,
    };
  }
  const path = pagePath(page.slug);
  const full: Request = { ...req, locale: page.locale, path, indexable: false };
  return {
    view: await pageView(scope, full, page, req.site.modules['blog'] === true),
    locale: page.locale,
    path,
  };
}

async function pageView(
  scope: SiteScope,
  req: Request,
  page: PublishedPage,
  blogEnabled: boolean,
): Promise<View> {
  const slug = page.slug;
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
  const settings = readSeoSettings(req.site.settings);
  const isHome = slug === HOME_SLUG;
  const logoId = isHome ? settings.organization?.logoMediaId : undefined;
  const [ctx, extraMedia] = await Promise.all([
    blockContext(scope, req, blocks, blogEnabled),
    loadMedia(
      scope,
      [page.ogImageId, logoId].flatMap((id) => (id ? [id] : [])),
      req.locale,
    ),
  ]);
  const title = page.seoTitle ?? (isHome ? req.site.name : `${page.title} | ${req.site.name}`);
  const homeUrl = crumbHome(req).url;
  const logo = logoId ? extraMedia.get(logoId) : undefined;
  const jsonLd: JsonLd[] = isHome
    ? [
        websiteJsonLd({ name: req.site.name, url: homeUrl, inLanguage: req.locale }),
        organizationJsonLd({
          name: req.site.name,
          url: homeUrl,
          organization: settings.organization,
          logoUrl: logo ? absoluteUrl(req.origin, logo.url) : undefined,
        }),
      ]
    : [
        breadcrumbJsonLd([
          crumbHome(req),
          {
            name: page.title,
            url: absoluteUrl(req.origin, localizePath(req.path, req.locale, req.site)),
          },
        ]),
      ];
  return {
    kind: 'page',
    heading: page.title,
    blocks,
    ctx,
    locales: page.locales,
    jsonLd,
    seo: buildSeo({
      ...seoBase(req),
      title,
      description: page.seoDescription,
      locales: page.locales,
      image:
        mediaOgImage(req, page.ogImageId ? extraMedia.get(page.ogImageId) : undefined) ??
        autoOgImage(req, isHome ? 'site' : `page/${page.slug}`, page.title),
    }),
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
    if (!term) return notFound(req);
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
  if (route.page > totalPages) return notFound(req);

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
  const title = `${heading}${route.page > 1 ? ` (${t('pagination.status', { page: route.page, total: totalPages })})` : ''} | ${req.site.name}`;
  const blogUrl = absoluteUrl(req.origin, href(req, blogPath({ kind: 'index', page: 1 })));
  const crumbs = [crumbHome(req), { name: t('blog.title'), url: blogUrl }];
  if (route.kind !== 'index') {
    crumbs.push({
      name: heading,
      url: absoluteUrl(req.origin, href(req, blogPath({ ...route, page: 1 }))),
    });
  }
  return {
    kind: 'blogList',
    jsonLd: [breadcrumbJsonLd(crumbs)],
    seo: buildSeo({ ...seoBase(req), title, image: autoOgImage(req, 'site', req.site.name) }),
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
  return post ? postDetailView(scope, req, post) : notFound(req);
}

async function postDetailView(scope: SiteScope, req: Request, post: PostDetail): Promise<View> {
  const media = await loadMedia(
    scope,
    [post.coverMediaId, post.author?.avatarMediaId ?? null].flatMap((id) => (id ? [id] : [])),
    req.locale,
  );
  const faq =
    post.faq.length > 0
      ? parseBlocks([{ id: 'faq', type: 'faq', v: 1, data: { items: post.faq } }]).blocks
      : [];
  const t = createTranslator(req.locale);
  const url = absoluteUrl(req.origin, href(req, blogPath({ kind: 'post', slug: post.slug })));
  const ogImage =
    mediaOgImage(req, post.coverMediaId ? media.get(post.coverMediaId) : undefined) ??
    autoOgImage(req, `post/${post.slug}`, post.title);
  const seo = buildSeo({
    ...seoBase(req),
    title: `${post.seoTitle ?? post.title} | ${req.site.name}`,
    description: post.seoDescription ?? post.excerpt,
    locales: post.locales,
    type: 'article',
    image: ogImage,
    article: {
      publishedAt: post.publishedAt,
      modifiedAt: post.updatedAt,
      section: post.categories[0]?.name,
      tags: post.tags.map((tag) => tag.name),
    },
  });
  const homeUrl = crumbHome(req).url;
  return {
    kind: 'post',
    seo,
    jsonLd: [
      articleJsonLd({
        headline: post.title,
        description: seo.description,
        url,
        image: ogImage.url,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        author: post.author
          ? {
              name: post.author.name,
              description: post.author.bio,
              image: absoluteMediaUrl(req, media.get(post.author.avatarMediaId ?? '')),
              sameAs: post.author.links.map((l) => l.url),
            }
          : undefined,
        siteUrl: homeUrl,
        siteName: req.site.name,
        inLanguage: req.locale,
        keywords: post.tags.map((tag) => tag.name),
      }),
      breadcrumbJsonLd([
        crumbHome(req),
        {
          name: t('blog.title'),
          url: absoluteUrl(req.origin, href(req, blogPath({ kind: 'index', page: 1 }))),
        },
        { name: post.title, url },
      ]),
    ],
    locales: post.locales,
    post: {
      title: post.title,
      excerpt: post.excerpt,
      publishedAt: post.publishedAt,
      updatedAt:
        post.updatedAt.getTime() - post.publishedAt.getTime() >= DAY_MS
          ? post.updatedAt
          : undefined,
      cover: image(media, post.coverMediaId),
      html: richTextToHtml(post.content),
      author: post.author
        ? {
            name: post.author.name,
            bio: post.author.bio,
            avatar: image(media, post.author.avatarMediaId),
            links: post.author.links,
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
