/**
 * Query toko publik (ADR 0034). Semua lewat `forSite` (selalu ter-scope situs).
 * Produk tampil bila: status `published`, `published_at` ≤ sekarang, punya terjemahan di bahasa
 * yang diminta, dan punya minimal satu varian aktif.
 */
import {
  localizedTextSchema,
  productMedia,
  products,
  productTranslations,
  productVariants,
  type Locale,
  type LocalizedText,
  type ProductVariant,
  type SiteScope,
} from '@allweb/db';
import { and, asc, desc, eq, gt, inArray, isNotNull, lte, sql, type SQL } from 'drizzle-orm';

export interface PriceRange {
  min: number;
  max: number;
  /** Harga coret terendah bila SEMUA varian aktif sedang diskon; selain itu null. */
  compareAt: number | null;
}

export interface ProductListItem {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  imageId: string | null;
  price: PriceRange;
  available: boolean;
}

export interface VariantView {
  id: string;
  /** Nama pilihan di bahasa ini (jatuh ke bahasa lain); null untuk varian tunggal tanpa nama. */
  name: string | null;
  sku: string | null;
  price: number;
  compareAtPrice: number | null;
  available: boolean;
  /** Sisa stok bila dilacak; null = tidak dilacak. */
  stock: number | null;
}

export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  description: unknown;
  seoTitle: string | null;
  seoDescription: string | null;
  imageIds: string[];
  variants: VariantView[];
  price: PriceRange;
  available: boolean;
  /** Bahasa yang punya terjemahan produk ini (pemilih bahasa, hreflang). */
  locales: Locale[];
  publishedAt: Date;
  updatedAt: Date;
}

/** Varian bisa dibeli: aktif dan stok tidak habis (stok tidak dilacak = selalu tersedia). */
export function isAvailable(v: Pick<ProductVariant, 'active' | 'stock'>): boolean {
  return v.active && (v.stock === null || v.stock > 0);
}

/** Nama varian di bahasa ini, jatuh ke bahasa lain; JSON rusak → null (tidak error). */
export function variantName(raw: unknown, locale: Locale): string | null {
  const parsed = localizedTextSchema.safeParse(raw);
  if (!parsed.success) return null;
  const text: LocalizedText = parsed.data;
  return text[locale] ?? Object.values(text).find((v) => typeof v === 'string' && v) ?? null;
}

export function priceRange(variants: readonly Pick<ProductVariant, 'price' | 'compareAtPrice'>[]) {
  const prices = variants.map((v) => v.price);
  const compares = variants.flatMap((v) => (v.compareAtPrice === null ? [] : [v.compareAtPrice]));
  const allDiscounted = variants.length > 0 && compares.length === variants.length;
  return {
    min: prices.length ? Math.min(...prices) : 0,
    max: prices.length ? Math.max(...prices) : 0,
    compareAt: allDiscounted ? Math.min(...compares) : null,
  } satisfies PriceRange;
}

function visible(locale: Locale, now: Date): SQL {
  const where = and(
    eq(products.status, 'published'),
    isNotNull(products.publishedAt),
    lte(products.publishedAt, now),
    sql`exists (select 1 from ${productTranslations} where ${productTranslations.productId} = ${products.id} and ${productTranslations.siteId} = ${products.siteId} and ${productTranslations.locale} = ${locale})`,
    sql`exists (select 1 from ${productVariants} where ${productVariants.productId} = ${products.id} and ${productVariants.siteId} = ${products.siteId} and ${productVariants.active} = 1)`,
  );
  if (!where) throw new Error('unreachable');
  return where;
}

const catalogOrder = [asc(products.position), desc(products.publishedAt), desc(products.id)];

async function activeVariants(scope: SiteScope, productIds: string[]) {
  if (productIds.length === 0) return new Map<string, ProductVariant[]>();
  const rows = await scope.findMany(
    productVariants,
    and(inArray(productVariants.productId, productIds), eq(productVariants.active, true)),
    { orderBy: [asc(productVariants.position), asc(productVariants.createdAt)] },
  );
  const byProduct = new Map<string, ProductVariant[]>();
  for (const v of rows) byProduct.set(v.productId, [...(byProduct.get(v.productId) ?? []), v]);
  return byProduct;
}

/** Gambar pertama (sampul) tiap produk. */
async function covers(scope: SiteScope, productIds: string[]) {
  if (productIds.length === 0) return new Map<string, string>();
  const rows = await scope.findMany(productMedia, inArray(productMedia.productId, productIds), {
    orderBy: [asc(productMedia.position), asc(productMedia.mediaId)],
  });
  const cover = new Map<string, string>();
  for (const r of rows) if (!cover.has(r.productId)) cover.set(r.productId, r.mediaId);
  return cover;
}

export async function listProducts(
  scope: SiteScope,
  opts: { locale: Locale; now: Date; limit: number; offset?: number },
): Promise<{ items: ProductListItem[]; total: number }> {
  const where = visible(opts.locale, opts.now);
  const [rows, total] = await Promise.all([
    scope.findMany(products, where, {
      orderBy: catalogOrder,
      limit: opts.limit,
      offset: opts.offset ?? 0,
    }),
    scope.count(products, where),
  ]);
  if (rows.length === 0) return { items: [], total };
  const ids = rows.map((r) => r.id);
  const [translations, variants, cover] = await Promise.all([
    scope.findMany(
      productTranslations,
      and(inArray(productTranslations.productId, ids), eq(productTranslations.locale, opts.locale)),
    ),
    activeVariants(scope, ids),
    covers(scope, ids),
  ]);
  const byProduct = new Map(translations.map((t) => [t.productId, t]));
  const items = rows.flatMap((row) => {
    const tr = byProduct.get(row.id);
    const vs = variants.get(row.id) ?? [];
    if (!tr || vs.length === 0) return [];
    return [
      {
        id: row.id,
        slug: row.slug,
        name: tr.name,
        summary: tr.summary,
        imageId: cover.get(row.id) ?? null,
        price: priceRange(vs),
        available: vs.some(isAvailable),
      },
    ];
  });
  return { items, total };
}

export async function getProduct(
  scope: SiteScope,
  opts: { slug: string; locale: Locale; now: Date },
): Promise<ProductDetail | null> {
  const row = await scope.findFirst(
    products,
    and(eq(products.slug, opts.slug), visible(opts.locale, opts.now)),
  );
  if (!row?.publishedAt) return null;
  const [translations, variants, images] = await Promise.all([
    scope.findMany(productTranslations, eq(productTranslations.productId, row.id)),
    activeVariants(scope, [row.id]),
    scope.findMany(productMedia, eq(productMedia.productId, row.id), {
      orderBy: [asc(productMedia.position), asc(productMedia.mediaId)],
    }),
  ]);
  const tr = translations.find((t) => t.locale === opts.locale);
  const vs = variants.get(row.id) ?? [];
  if (!tr || vs.length === 0) return null;
  const updatedAt = new Date(
    Math.max(
      row.updatedAt.getTime(),
      tr.updatedAt.getTime(),
      ...vs.map((v) => v.updatedAt.getTime()),
    ),
  );
  return {
    id: row.id,
    slug: row.slug,
    name: tr.name,
    summary: tr.summary,
    description: tr.description,
    seoTitle: tr.seoTitle,
    seoDescription: tr.seoDescription,
    imageIds: images.map((i) => i.mediaId),
    variants: vs.map((v) => ({
      id: v.id,
      name: variantName(v.name, opts.locale),
      sku: v.sku,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      available: isAvailable(v),
      stock: v.stock,
    })),
    price: priceRange(vs),
    available: vs.some(isAvailable),
    locales: translations.map((t) => t.locale),
    publishedAt: row.publishedAt,
    updatedAt,
  };
}

/** Produk tampil + bahasa terjemahannya (untuk sitemap dengan hreflang). */
export async function listProductsForSitemap(
  scope: SiteScope,
  now: Date,
): Promise<{ slug: string; locales: Locale[]; updatedAt: Date }[]> {
  const where = and(
    eq(products.status, 'published'),
    isNotNull(products.publishedAt),
    lte(products.publishedAt, now),
    sql`exists (select 1 from ${productVariants} where ${productVariants.productId} = ${products.id} and ${productVariants.siteId} = ${products.siteId} and ${productVariants.active} = 1)`,
  );
  const rows = await scope.findMany(products, where, { orderBy: catalogOrder });
  if (rows.length === 0) return [];
  const translations = await scope.findMany(
    productTranslations,
    inArray(
      productTranslations.productId,
      rows.map((r) => r.id),
    ),
  );
  return rows.flatMap((row) => {
    const trs = translations.filter((t) => t.productId === row.id);
    if (trs.length === 0) return [];
    const updated = Math.max(row.updatedAt.getTime(), ...trs.map((t) => t.updatedAt.getTime()));
    return [{ slug: row.slug, locales: trs.map((t) => t.locale), updatedAt: new Date(updated) }];
  });
}

/** Produk terjadwal berikutnya (untuk batas umur edge cache, seperti artikel terjadwal). */
export async function nextScheduledProduct(scope: SiteScope, now: Date): Promise<Date | null> {
  const [next] = await scope.findMany(
    products,
    and(eq(products.status, 'published'), gt(products.publishedAt, now)),
    { orderBy: asc(products.publishedAt), limit: 1 },
  );
  return next?.publishedAt ?? null;
}
