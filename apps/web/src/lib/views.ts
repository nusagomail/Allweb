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
  richTextSchema,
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
  productJsonLd,
  readSeoSettings,
  websiteJsonLd,
  type BlogListView,
  type CartLineView,
  type CartView,
  type CheckoutView,
  type Locale,
  type OrderStatusView,
  type PostView,
  type PriceView,
  type ProductListView,
  type ProductView,
  type PublishedPage,
  type ResolvedSite,
  type SeoImage,
  type SeoInput,
  type SeoMeta,
  type ShopNotice,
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
import {
  CURRENCIES,
  MAX_QUANTITY,
  PRODUCTS_PER_PAGE,
  closeUnpaidOrder,
  formatPrice,
  getOrderForCustomer,
  getProduct,
  listProducts,
  isManualMethod,
  isPaymentMethod,
  matchShopRoute,
  readPaymentSettings,
  readShopSettings,
  resolveCart,
  shopModuleEnabled,
  shopPath,
  whatsappHref,
  type CartLine,
  type PaymentMethod,
  type PriceRange,
  type ResolvedCartLine,
} from '@allweb/module-shop';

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
  | (Head & { kind: 'shopList'; view: ProductListView })
  | (Head & { kind: 'product'; product: ProductView; locales: Locale[] })
  | (Head & { kind: 'cart'; view: CartView; rewriteCart: CartLine[] | null })
  | (Head & { kind: 'checkout'; view: CheckoutView })
  | (Head & { kind: 'order'; view: OrderStatusView })
  | (Head & { kind: 'notFound' });

/** Tampilan berisi data pribadi pembeli: tidak boleh di-cache di mana pun. */
export const isPrivateView = (view: View): boolean =>
  view.kind === 'cart' || view.kind === 'checkout' || view.kind === 'order';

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
  /** Isi keranjang dari cookie (ADR 0036). */
  cart: CartLine[];
  /** Metode bayar yang bisa dipilih di situs ini (ADR 0039); kosong = checkout mati. */
  paymentMethods: PaymentMethod[];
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
  const shop = shopModuleEnabled(req.site) ? matchShopRoute(req.path) : null;
  if (shop) {
    switch (shop.kind) {
      case 'product':
        return productView(scope, req, shop.slug);
      case 'index':
        return shopList(scope, req, shop.page);
      case 'order':
        return orderView(scope, req, shop.id);
      case 'cart':
      case 'checkout':
        if (req.paymentMethods.length === 0) return notFound(req);
        return shop.kind === 'cart' ? cartView(scope, req) : checkoutView(scope, req);
    }
  }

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
    toolsEnabled: req.site.modules['tools'] === true,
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

function image(media: Map<string, ResolvedMedia>, id: string | null): ResolvedImage | undefined {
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

// ---- Toko (ADR 0034) ---------------------------------------------------------

/** Deskripsi produk dari database divalidasi ulang; isi rusak → kosong (bukan error). */
function productHtml(raw: unknown): string {
  const parsed = richTextSchema.safeParse(raw);
  return parsed.success ? richTextToHtml(parsed.data) : '';
}

/** Batas "stok tinggal sedikit" yang ditampilkan ke pengunjung. */
const LOW_STOCK = 5;

function priceView(req: Request, range: PriceRange): PriceView {
  const { currency } = readShopSettings(req.site.settings);
  const fmt = (n: number) => formatPrice(n, currency, req.locale);
  const t = createTranslator(req.locale);
  return {
    label: range.min === range.max ? fmt(range.min) : t('shop.from', { price: fmt(range.min) }),
    compareAt:
      range.compareAt !== null && range.min === range.max ? fmt(range.compareAt) : undefined,
  };
}

async function shopList(scope: SiteScope, req: Request, page: number): Promise<View> {
  const t = createTranslator(req.locale);
  const { items, total } = await listProducts(scope, {
    locale: req.locale,
    now: req.now,
    limit: PRODUCTS_PER_PAGE,
    offset: (page - 1) * PRODUCTS_PER_PAGE,
  });
  const totalPages = Math.max(1, Math.ceil(total / PRODUCTS_PER_PAGE));
  if (page > totalPages) return notFound(req);
  const media = await loadMedia(
    scope,
    items.flatMap((p) => (p.imageId ? [p.imageId] : [])),
    req.locale,
  );
  const at = (n: number) => href(req, shopPath({ kind: 'index', page: n }));
  const heading = t('shop.title');
  const title = `${heading}${page > 1 ? ` (${t('pagination.status', { page, total: totalPages })})` : ''} | ${req.site.name}`;
  return {
    kind: 'shopList',
    jsonLd: [
      breadcrumbJsonLd([crumbHome(req), { name: heading, url: absoluteUrl(req.origin, at(1)) }]),
    ],
    seo: buildSeo({ ...seoBase(req), title, image: autoOgImage(req, 'site', req.site.name) }),
    view: {
      heading,
      products: items.map((p) => ({
        name: p.name,
        href: href(req, shopPath({ kind: 'product', slug: p.slug })),
        summary: p.summary,
        price: priceView(req, p.price),
        available: p.available,
        image: image(media, p.imageId),
      })),
      pagination: {
        page,
        totalPages,
        prevHref: page > 1 ? at(page - 1) : undefined,
        nextHref: page < totalPages ? at(page + 1) : undefined,
      },
    },
  };
}

async function productView(scope: SiteScope, req: Request, slug: string): Promise<View> {
  const product = await getProduct(scope, { slug, locale: req.locale, now: req.now });
  if (!product) return notFound(req);
  const t = createTranslator(req.locale);
  const media = await loadMedia(scope, product.imageIds, req.locale);
  const images = product.imageIds.flatMap((id) => {
    const img = image(media, id);
    return img ? [img] : [];
  });
  const url = absoluteUrl(req.origin, href(req, shopPath({ kind: 'product', slug })));
  const shopUrl = absoluteUrl(req.origin, href(req, shopPath({ kind: 'index', page: 1 })));
  const ogImage =
    mediaOgImage(req, product.imageIds[0] ? media.get(product.imageIds[0]) : undefined) ??
    autoOgImage(req, 'site', product.name);
  const seo = buildSeo({
    ...seoBase(req),
    title: `${product.seoTitle ?? product.name} | ${req.site.name}`,
    description: product.seoDescription ?? product.summary,
    locales: product.locales,
    image: ogImage,
  });
  const { currency } = readShopSettings(req.site.settings);
  return {
    kind: 'product',
    seo,
    locales: product.locales,
    jsonLd: [
      productJsonLd({
        name: product.name,
        description: seo.description,
        url,
        images: product.imageIds.flatMap((id) => {
          const abs = absoluteMediaUrl(req, media.get(id));
          return abs ? [abs] : [];
        }),
        currency,
        offers: product.variants.map((v) => ({
          price: v.price,
          sku: v.sku,
          availability: v.available ? 'InStock' : 'OutOfStock',
        })),
        siteUrl: crumbHome(req).url,
        siteName: req.site.name,
        inLanguage: req.locale,
      }),
      breadcrumbJsonLd([
        crumbHome(req),
        { name: t('shop.title'), url: shopUrl },
        { name: product.name, url },
      ]),
    ],
    product: {
      name: product.name,
      summary: product.summary,
      price: priceView(req, product.price),
      available: product.available,
      images,
      html: productHtml(product.description),
      variants: product.variants.map((v) => ({
        name: v.name,
        sku: v.sku,
        price: priceView(req, {
          min: v.price,
          max: v.price,
          compareAt: v.compareAtPrice,
        }),
        available: v.available,
        lowStock: v.available && v.stock !== null && v.stock <= LOW_STOCK ? v.stock : undefined,
      })),
      shopHref: href(req, shopPath({ kind: 'index', page: 1 })),
      buy:
        req.paymentMethods.length > 0
          ? {
              action: CART_ENDPOINT,
              locale: req.locale,
              cartHref: href(req, shopPath({ kind: 'cart' })),
              options: product.variants.map((v) => ({
                id: v.id,
                label: `${v.name ?? product.name} · ${priceView(req, { min: v.price, max: v.price, compareAt: null }).label}`,
                available: v.available,
              })),
            }
          : undefined,
    },
  };
}

// ---- Keranjang, checkout, status pesanan (ADR 0036) -------------------------------

export const CART_ENDPOINT = '/api/shop/cart';
export const CHECKOUT_ENDPOINT = '/api/shop/checkout';

const SHOP_NOTICES: readonly ShopNotice[] = [
  'changed',
  'empty',
  'invalid',
  'limited',
  'error',
  'unavailable',
];

function noticeFrom(url: URL): ShopNotice | undefined {
  const raw = url.searchParams.get('notice');
  return SHOP_NOTICES.find((n) => n === raw);
}

/** Halaman pribadi: noindex, tanpa JSON-LD. */
function privateHead(req: Request, heading: string): Head {
  return {
    jsonLd: [],
    seo: buildSeo({ ...seoBase(req), title: `${heading} | ${req.site.name}`, indexable: false }),
  };
}

async function cartLineViews(
  scope: SiteScope,
  req: Request,
  lines: ResolvedCartLine[],
): Promise<CartLineView[]> {
  const { currency } = readShopSettings(req.site.settings);
  const fmt = (n: number) => formatPrice(n, currency, req.locale);
  const media = await loadMedia(
    scope,
    [...new Set(lines.flatMap((l) => (l.imageId ? [l.imageId] : [])))],
    req.locale,
  );
  return lines.map((l) => ({
    variantId: l.variantId,
    name: l.productName,
    variantName: l.variantName,
    href: href(req, shopPath({ kind: 'product', slug: l.slug })),
    image: image(media, l.imageId),
    unitPrice: fmt(l.unitPrice),
    quantity: l.quantity,
    max: l.stock === null ? MAX_QUANTITY : Math.min(l.stock, MAX_QUANTITY),
    lineTotal: fmt(l.lineTotal),
  }));
}

async function cartView(scope: SiteScope, req: Request): Promise<View> {
  const t = createTranslator(req.locale);
  const cart = await resolveCart(scope, req.cart, { locale: req.locale, now: req.now });
  const { currency } = readShopSettings(req.site.settings);
  return {
    kind: 'cart',
    ...privateHead(req, t('shop.cart')),
    rewriteCart: cart.adjusted ? cart.normalized : null,
    view: {
      lines: await cartLineViews(scope, req, cart.lines),
      subtotal: formatPrice(cart.subtotal, currency, req.locale),
      adjusted: cart.adjusted,
      notice: noticeFrom(req.url),
      action: CART_ENDPOINT,
      locale: req.locale,
      checkoutHref: href(req, shopPath({ kind: 'checkout' })),
      shopHref: href(req, shopPath({ kind: 'index', page: 1 })),
    },
  };
}

async function checkoutView(scope: SiteScope, req: Request): Promise<View> {
  const t = createTranslator(req.locale);
  const cart = await resolveCart(scope, req.cart, { locale: req.locale, now: req.now });
  // Keranjang kosong atau berubah → kembali ke keranjang dulu (dicek di halaman, lihat template).
  const { currency } = readShopSettings(req.site.settings);
  return {
    kind: 'checkout',
    ...privateHead(req, t('shop.checkoutTitle')),
    view: {
      lines: await cartLineViews(scope, req, cart.adjusted ? [] : cart.lines),
      subtotal: formatPrice(cart.subtotal, currency, req.locale),
      expectedTotal: cart.subtotal,
      methods: req.paymentMethods,
      notice: noticeFrom(req.url),
      action: CHECKOUT_ENDPOINT,
      locale: req.locale,
      cartHref: href(req, shopPath({ kind: 'cart' })),
    },
  };
}

async function orderView(scope: SiteScope, req: Request, id: string): Promise<View> {
  const token = req.url.searchParams.get('t') ?? '';
  let found = await getOrderForCustomer(scope, id, token);
  if (!found) return notFound(req);
  // Lewat batas bayar → tutup sekarang (stok kembali), tanpa menunggu proses berkala.
  if (found.order.status === 'pending_payment' && found.order.expiresAt <= req.now) {
    await closeUnpaidOrder(scope, id, 'expired', req.now);
    found = (await getOrderForCustomer(scope, id, token)) ?? found;
  }
  const { order, items, payment } = found;
  const t = createTranslator(req.locale);
  const currency = CURRENCIES.find((c) => c === order.currency) ?? 'IDR';
  const fmt = (n: number) => formatPrice(n, currency, req.locale);
  const pending = order.status === 'pending_payment';
  const manualInstructions = () => {
    const settings = readPaymentSettings(req.site.settings);
    const vars = {
      site: req.site.name,
      number: order.number,
      total: fmt(order.total),
      name: order.customerName,
    };
    const message =
      order.paymentProvider === 'cod' ? t('shop.wa.cod', vars) : t('shop.wa.bank_transfer', vars);
    return {
      accounts: order.paymentProvider === 'bank_transfer' ? settings.bankTransfer.accounts : [],
      whatsappHref: whatsappHref(settings.whatsapp, message) ?? undefined,
    };
  };
  return {
    kind: 'order',
    ...privateHead(req, t('shop.order.title', { number: order.number })),
    view: {
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      expiresAt: pending ? order.expiresAt : undefined,
      items: items.map((i) => ({
        name: i.productName,
        variantName: i.variantName,
        quantity: i.quantity,
        lineTotal: fmt(i.lineTotal),
      })),
      total: fmt(order.total),
      customer: {
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone,
        address: order.shippingAddress,
        note: order.note,
      },
      payHref:
        pending && payment?.status === 'pending' && payment.checkoutUrl
          ? payment.checkoutUrl
          : undefined,
      method: isPaymentMethod(order.paymentProvider) ? order.paymentProvider : 'other',
      manual: pending && isManualMethod(order.paymentProvider) ? manualInstructions() : undefined,
      shopHref: href(req, shopPath({ kind: 'index', page: 1 })),
    },
  };
}
