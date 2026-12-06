/**
 * Admin toko (WORKPLAN Fase 4 tugas 5, ADR 0035). Berbeda dengan halaman/artikel, produk
 * tidak memakai tabel draf: perubahan langsung berlaku. Produk yang belum siap cukup
 * disimpan sebagai `draft` (tidak tampil); produk terbit bisa disembunyikan lagi kapan saja.
 *
 * Semua query lewat `SiteScope` (`forSite`), jadi tidak bisa menyentuh situs lain.
 */
import { richTextSchema } from '@allweb/blocks';
import { failure, oneLine, optionalText, zodIssues, type ValidationResult } from '@allweb/core';
import {
  contentSlugSchema,
  localizedTextSchema,
  media,
  productMedia,
  products,
  productTranslations,
  productVariants,
  type Locale,
  type LocalizedText,
  type Product,
  type ProductTranslation,
  type ProductVariant,
  type SiteScope,
} from '@allweb/db';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';

import { isAvailable } from './queries';
import { RESERVED_PRODUCT_SLUGS } from './routes';

/** Batas wajar supaya salah ketik (mis. kelebihan nol) tidak tersimpan. */
export const MAX_PRICE = 1_000_000_000_000;
export const MAX_STOCK = 1_000_000;
export const MAX_VARIANTS = 50;
export const MAX_IMAGES = 12;
const MIN_SCHEDULE_MS = 60_000;

// ---- Angka dari form -----------------------------------------------------------------

/**
 * Angka bulat dari isian form. Pemisah ribuan (titik, koma, spasi) dan awalan "Rp" boleh,
 * huruf & desimal ditolak. Kosong → `null`.
 */
export function parseWholeNumber(raw: unknown): number | null | 'invalid' {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isSafeInteger(raw) ? raw : 'invalid';
  if (typeof raw !== 'string') return 'invalid';
  const text = raw.trim().replace(/^rp\.?\s*/i, '');
  if (text === '') return null;
  // Angka polos, atau dengan pemisah ribuan per 3 digit ("150.000", "1,250,000", "1 000").
  // "1,5" ditolak: bisa berarti desimal.
  if (!/^(?:\d+|\d{1,3}(?:[.,\s]\d{3})+)$/.test(text)) return 'invalid';
  const digits = text.replace(/[.,\s]/g, '');
  return digits.length > 15 ? 'invalid' : Number(digits);
}

const wholeNumber = (label: string, max: number) =>
  z.unknown().transform((raw, ctx): number | null => {
    const n = parseWholeNumber(raw);
    if (n === 'invalid') {
      ctx.addIssue({ code: 'custom', message: `${label} harus angka bulat` });
      return z.NEVER;
    }
    if (n !== null && n > max) {
      ctx.addIssue({ code: 'custom', message: `${label} terlalu besar` });
      return z.NEVER;
    }
    return n;
  });

const requiredPrice = wholeNumber('Harga', MAX_PRICE).refine(
  (v) => v !== null,
  'Harga wajib diisi',
);

// ---- Daftar --------------------------------------------------------------------------

export type AdminProductState = 'draft' | 'published' | 'scheduled';

/** Tayang di situs publik (terbit dan waktunya sudah lewat). */
export const isProductLive = (p: Pick<Product, 'status' | 'publishedAt'>, now: Date): boolean =>
  p.status === 'published' && p.publishedAt !== null && p.publishedAt <= now;

export function productState(
  p: Pick<Product, 'status' | 'publishedAt'>,
  now: Date,
): AdminProductState {
  if (p.status !== 'published') return 'draft';
  return p.publishedAt && p.publishedAt > now ? 'scheduled' : 'published';
}

export interface AdminProductRow {
  id: string;
  slug: string;
  state: AdminProductState;
  names: Partial<Record<Locale, string>>;
  locales: Locale[];
  imageId: string | null;
  variantCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  /** Jumlah stok varian aktif yang dilacak; null = tidak ada yang dilacak. */
  stock: number | null;
  available: boolean;
  position: number;
  publishedAt: Date | null;
  updatedAt: Date;
}

export async function listProductsForAdmin(
  scope: SiteScope,
  now: Date,
): Promise<AdminProductRow[]> {
  const [list, trs, vars, imgs] = await Promise.all([
    scope.findMany(products, undefined, {
      orderBy: [asc(products.position), asc(products.createdAt), asc(products.id)],
    }),
    scope.findMany(productTranslations),
    scope.findMany(productVariants),
    scope.findMany(productMedia, undefined, {
      orderBy: [asc(productMedia.position), asc(productMedia.mediaId)],
    }),
  ]);
  return list.map((p) => {
    const names: Partial<Record<Locale, string>> = {};
    for (const t of trs) if (t.productId === p.id) names[t.locale] = t.name;
    const active = vars.filter((v) => v.productId === p.id && v.active);
    const prices = active.map((v) => v.price);
    const tracked = active.filter((v) => v.stock !== null);
    return {
      id: p.id,
      slug: p.slug,
      state: productState(p, now),
      names,
      locales: Object.keys(names) as Locale[],
      imageId: imgs.find((i) => i.productId === p.id)?.mediaId ?? null,
      variantCount: vars.filter((v) => v.productId === p.id).length,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      stock: tracked.length ? tracked.reduce((sum, v) => sum + (v.stock ?? 0), 0) : null,
      available: active.some(isAvailable),
      position: p.position,
      publishedAt: p.publishedAt,
      updatedAt: p.updatedAt,
    };
  });
}

const reservedSlug = () =>
  failure('Alamat ini dipakai halaman toko (keranjang/checkout); pilih alamat lain', 'slug');

// ---- Buat ----------------------------------------------------------------------------

export const createProductInputSchema = z.object({
  name: oneLine(200).min(1, 'Nama produk wajib diisi'),
  slug: contentSlugSchema,
  price: requiredPrice,
  locale: z.enum(['id', 'en']),
});

/** Produk baru: draf, satu terjemahan, satu varian tanpa nama (stok tidak dilacak). */
export async function createProduct(
  scope: SiteScope,
  input: unknown,
): Promise<ValidationResult<Product>> {
  const parsed = createProductInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const { name, slug, price, locale } = parsed.data;
  if (RESERVED_PRODUCT_SLUGS.includes(slug)) return reservedSlug();
  if (await scope.findFirst(products, eq(products.slug, slug))) {
    return failure('Alamat (slug) ini sudah dipakai', 'slug');
  }
  const last = await scope.findMany(products, undefined, {
    orderBy: asc(products.position),
  });
  const position = last.length ? Math.max(...last.map((p) => p.position)) + 1 : 0;
  const id = crypto.randomUUID();
  const [product] = await scope.insert(products, { id, slug, status: 'draft', position });
  await scope.insert(productTranslations, { productId: id, locale, name });
  await scope.insert(productVariants, {
    id: crypto.randomUUID(),
    productId: id,
    price,
  });
  if (!product) throw new Error('Gagal membuat produk');
  return { ok: true, value: product };
}

// ---- Baca untuk editor ---------------------------------------------------------------

export interface ProductEditorData {
  product: Product;
  state: AdminProductState;
  translations: Partial<Record<Locale, ProductTranslation>>;
  /** Semua varian (termasuk nonaktif), berurutan. */
  variants: ProductVariant[];
  /** Foto berurutan; yang pertama = sampul. */
  mediaIds: string[];
}

export async function getProductForEditor(
  scope: SiteScope,
  productId: string,
  now: Date,
): Promise<ProductEditorData | null> {
  const product = await scope.findFirst(products, eq(products.id, productId));
  if (!product) return null;
  const [trs, variants, imgs] = await Promise.all([
    scope.findMany(productTranslations, eq(productTranslations.productId, productId)),
    scope.findMany(productVariants, eq(productVariants.productId, productId), {
      orderBy: [asc(productVariants.position), asc(productVariants.createdAt)],
    }),
    scope.findMany(productMedia, eq(productMedia.productId, productId), {
      orderBy: [asc(productMedia.position), asc(productMedia.mediaId)],
    }),
  ]);
  const translations: Partial<Record<Locale, ProductTranslation>> = {};
  for (const t of trs) translations[t.locale] = t;
  return {
    product,
    state: productState(product, now),
    translations,
    variants,
    mediaIds: imgs.map((i) => i.mediaId),
  };
}

async function touch(scope: SiteScope, productId: string): Promise<void> {
  await scope.update(products, { updatedAt: new Date() }, eq(products.id, productId));
}

async function findProduct(scope: SiteScope, productId: string): Promise<Product | null> {
  return scope.findFirst(products, eq(products.id, productId));
}

// ---- Isi per bahasa ------------------------------------------------------------------

export const productTranslationInputSchema = z.object({
  name: oneLine(200).min(1, 'Nama produk wajib diisi'),
  summary: optionalText(z.string().trim().max(500)).default(null),
  /** Tidak dikirim (mis. JavaScript mati) → deskripsi lama dipertahankan. */
  description: richTextSchema.optional(),
  seoTitle: optionalText(oneLine(120)).default(null),
  seoDescription: optionalText(z.string().trim().max(300)).default(null),
});

export async function saveProductTranslation(
  scope: SiteScope,
  productId: string,
  locale: Locale,
  input: unknown,
): Promise<ValidationResult<ProductTranslation>> {
  if (!(await findProduct(scope, productId))) return failure('Produk tidak ditemukan');
  const parsed = productTranslationInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const { description, ...rest } = parsed.data;
  const values = { ...rest, ...(description ? { description } : {}), updatedAt: new Date() };
  const where = and(
    eq(productTranslations.productId, productId),
    eq(productTranslations.locale, locale),
  );
  const [updated] = await scope.update(productTranslations, values, where);
  const saved =
    updated ?? (await scope.insert(productTranslations, { productId, locale, ...values }))[0];
  if (!saved) throw new Error('Gagal menyimpan terjemahan');
  await touch(scope, productId);
  return { ok: true, value: saved };
}

/** Hapus isi satu bahasa. Bahasa terakhir tidak bisa dihapus. */
export async function deleteProductTranslation(
  scope: SiteScope,
  productId: string,
  locale: Locale,
): Promise<ValidationResult<null>> {
  const others = await scope.count(
    productTranslations,
    and(eq(productTranslations.productId, productId), ne(productTranslations.locale, locale)),
  );
  if (others === 0) return failure('Produk harus punya isi di minimal satu bahasa');
  await scope.delete(
    productTranslations,
    and(eq(productTranslations.productId, productId), eq(productTranslations.locale, locale)),
  );
  await touch(scope, productId);
  return { ok: true, value: null };
}

// ---- Varian (pilihan), harga, stok ---------------------------------------------------

export const variantInputSchema = z
  .object({
    /** Nama pilihan di bahasa yang sedang diedit; kosong = tanpa nama (varian tunggal). */
    name: optionalText(oneLine(80)).default(null),
    sku: optionalText(
      z
        .string()
        .trim()
        .max(64, 'SKU maksimal 64 karakter')
        .regex(/^[A-Za-z0-9._-]+$/, 'SKU hanya huruf, angka, titik, garis bawah, tanda hubung'),
    ).default(null),
    price: requiredPrice,
    compareAtPrice: wholeNumber('Harga coret', MAX_PRICE).default(null),
    /** Kosong = stok tidak dihitung (selalu tersedia). */
    stock: wholeNumber('Stok', MAX_STOCK).default(null),
    active: z.preprocess((v) => v === true || v === 'on' || v === '1' || v === 'true', z.boolean()),
  })
  .superRefine((v, ctx) => {
    if (v.compareAtPrice !== null && v.compareAtPrice <= v.price) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice'],
        message: 'Harga coret harus lebih tinggi dari harga jual (kosongkan bila tidak diskon)',
      });
    }
  });

function mergeName(current: unknown, locale: Locale, name: string | null): LocalizedText {
  const parsed = localizedTextSchema.safeParse(current);
  const others = Object.entries(parsed.success ? parsed.data : {}).filter(([l]) => l !== locale);
  return Object.fromEntries(name ? [...others, [locale, name]] : others);
}

async function skuTaken(scope: SiteScope, sku: string | null, exceptId?: string) {
  if (!sku) return false;
  const where = exceptId
    ? and(eq(productVariants.sku, sku), ne(productVariants.id, exceptId))
    : eq(productVariants.sku, sku);
  return (await scope.count(productVariants, where)) > 0;
}

export async function addVariant(
  scope: SiteScope,
  productId: string,
  locale: Locale,
  input: unknown,
): Promise<ValidationResult<ProductVariant>> {
  if (!(await findProduct(scope, productId))) return failure('Produk tidak ditemukan');
  const parsed = variantInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const v = parsed.data;
  const existing = await scope.findMany(productVariants, eq(productVariants.productId, productId));
  if (existing.length >= MAX_VARIANTS) {
    return failure(`Maksimal ${String(MAX_VARIANTS)} pilihan per produk`);
  }
  if (await skuTaken(scope, v.sku)) return failure('SKU ini sudah dipakai produk lain', 'sku');
  const [row] = await scope.insert(productVariants, {
    id: crypto.randomUUID(),
    productId,
    name: mergeName({}, locale, v.name),
    sku: v.sku,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    stock: v.stock,
    active: v.active,
    position: existing.length ? Math.max(...existing.map((e) => e.position)) + 1 : 0,
  });
  if (!row) throw new Error('Gagal menambah pilihan');
  await touch(scope, productId);
  return { ok: true, value: row };
}

export async function updateVariant(
  scope: SiteScope,
  productId: string,
  variantId: string,
  locale: Locale,
  input: unknown,
): Promise<ValidationResult<ProductVariant>> {
  const current = await scope.findFirst(
    productVariants,
    and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)),
  );
  if (!current) return failure('Pilihan tidak ditemukan');
  const parsed = variantInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const v = parsed.data;
  if (await skuTaken(scope, v.sku, variantId)) {
    return failure('SKU ini sudah dipakai produk lain', 'sku');
  }
  const [row] = await scope.update(
    productVariants,
    {
      name: mergeName(current.name, locale, v.name),
      sku: v.sku,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      stock: v.stock,
      active: v.active,
    },
    eq(productVariants.id, variantId),
  );
  if (!row) throw new Error('Gagal menyimpan pilihan');
  await touch(scope, productId);
  return { ok: true, value: row };
}

/** Hapus satu pilihan. Pilihan terakhir tidak bisa dihapus (produk wajib punya harga). */
export async function deleteVariant(
  scope: SiteScope,
  productId: string,
  variantId: string,
): Promise<ValidationResult<null>> {
  const all = await scope.findMany(productVariants, eq(productVariants.productId, productId));
  if (!all.some((v) => v.id === variantId)) return failure('Pilihan tidak ditemukan');
  if (all.length === 1) return failure('Produk harus punya minimal satu pilihan harga');
  await scope.delete(productVariants, eq(productVariants.id, variantId));
  await touch(scope, productId);
  return { ok: true, value: null };
}

/** Geser pilihan satu langkah ke atas/bawah. */
export async function moveVariant(
  scope: SiteScope,
  productId: string,
  variantId: string,
  direction: 'up' | 'down',
): Promise<boolean> {
  const list = await scope.findMany(productVariants, eq(productVariants.productId, productId), {
    orderBy: [asc(productVariants.position), asc(productVariants.createdAt)],
  });
  const ids = moveItem(
    list.map((v) => v.id),
    variantId,
    direction,
  );
  if (!ids) return false;
  for (const [position, id] of ids.entries()) {
    await scope.update(productVariants, { position }, eq(productVariants.id, id));
  }
  await touch(scope, productId);
  return true;
}

/** Urutan baru setelah `id` digeser; `null` bila tidak ada / sudah di ujung. */
export function moveItem(ids: string[], id: string, direction: 'up' | 'down'): string[] | null {
  const i = ids.indexOf(id);
  const j = direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  const a = ids[i];
  const b = ids[j];
  if (a === undefined || b === undefined) return null;
  const next = [...ids];
  next[i] = b;
  next[j] = a;
  return next;
}

// ---- Foto ----------------------------------------------------------------------------

/**
 * Ganti daftar foto (berurutan; pertama = sampul). Semua harus gambar milik situs ini.
 */
export async function setProductImages(
  scope: SiteScope,
  productId: string,
  mediaIds: readonly string[],
): Promise<ValidationResult<string[]>> {
  if (!(await findProduct(scope, productId))) return failure('Produk tidak ditemukan');
  const ids = [...new Set(mediaIds)];
  if (ids.length > MAX_IMAGES) return failure(`Maksimal ${String(MAX_IMAGES)} foto per produk`);
  const rows = ids.length ? await scope.findMany(media, inArray(media.id, ids)) : [];
  if (rows.length !== ids.length) return failure('Foto tidak ditemukan di pustaka media');
  if (rows.some((m) => !m.mime.startsWith('image/'))) {
    return failure('Foto produk harus gambar, bukan video');
  }
  await scope.delete(productMedia, eq(productMedia.productId, productId));
  for (const [position, mediaId] of ids.entries()) {
    await scope.insert(productMedia, { productId, mediaId, position });
  }
  await touch(scope, productId);
  return { ok: true, value: ids };
}

// ---- Terbit, jadwal, sembunyikan -----------------------------------------------------

export type ProductPublishMode = { mode: 'now' } | { mode: 'schedule'; at: Date };

/**
 * Terbitkan sekarang atau jadwalkan. Syarat: punya isi minimal satu bahasa dan minimal satu
 * pilihan aktif (kalau tidak, produk tidak akan tampil di toko).
 */
export async function publishProduct(
  scope: SiteScope,
  productId: string,
  when: ProductPublishMode,
  now: Date,
): Promise<ValidationResult<Product>> {
  const product = await findProduct(scope, productId);
  if (!product) return failure('Produk tidak ditemukan');
  const [trCount, activeCount] = await Promise.all([
    scope.count(productTranslations, eq(productTranslations.productId, productId)),
    scope.count(
      productVariants,
      and(eq(productVariants.productId, productId), eq(productVariants.active, true)),
    ),
  ]);
  if (trCount === 0) return failure('Produk belum punya nama & deskripsi');
  if (activeCount === 0) return failure('Aktifkan minimal satu pilihan harga dulu');
  let publishedAt: Date;
  if (when.mode === 'schedule') {
    if (isProductLive(product, now)) {
      return failure('Produk ini sudah tayang, jadi tidak bisa dijadwalkan', 'at');
    }
    if (when.at.getTime() < now.getTime() + MIN_SCHEDULE_MS) {
      return failure('Waktu jadwal harus di masa depan', 'at');
    }
    publishedAt = when.at;
  } else {
    if (isProductLive(product, now)) return failure('Produk ini sudah tayang');
    publishedAt = now;
  }
  const [saved] = await scope.update(
    products,
    { status: 'published', publishedAt },
    eq(products.id, productId),
  );
  if (!saved) throw new Error('Gagal menerbitkan produk');
  return { ok: true, value: saved };
}

/**
 * Sembunyikan dari toko (kembali jadi draf), juga membatalkan jadwal. Tanggal terbit lama
 * disimpan supaya alamatnya tetap terkunci (tautan lama tidak rusak).
 */
export async function unpublishProduct(
  scope: SiteScope,
  productId: string,
): Promise<ValidationResult<Product>> {
  const product = await findProduct(scope, productId);
  if (!product) return failure('Produk tidak ditemukan');
  if (product.status !== 'published') return failure('Produk ini belum terbit');
  const [saved] = await scope.update(products, { status: 'draft' }, eq(products.id, productId));
  if (!saved) throw new Error('Gagal menyembunyikan produk');
  return { ok: true, value: saved };
}

// ---- Pengaturan & hapus --------------------------------------------------------------

export const productSettingsSchema = z.object({
  slug: contentSlugSchema,
  position: wholeNumber('Urutan', 10_000).default(null),
});

/** Alamat hanya bisa diubah selama produk belum pernah terbit (tautan lama tidak rusak). */
export async function updateProductSettings(
  scope: SiteScope,
  productId: string,
  input: unknown,
): Promise<ValidationResult<Product>> {
  const product = await findProduct(scope, productId);
  if (!product) return failure('Produk tidak ditemukan');
  const parsed = productSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const { slug, position } = parsed.data;
  if (slug !== product.slug) {
    if (product.publishedAt) {
      return failure('Alamat produk yang sudah pernah terbit tidak bisa diubah', 'slug');
    }
    if (RESERVED_PRODUCT_SLUGS.includes(slug)) return reservedSlug();
    if (await scope.findFirst(products, eq(products.slug, slug))) {
      return failure('Alamat (slug) ini sudah dipakai', 'slug');
    }
  }
  const [saved] = await scope.update(
    products,
    { slug, position: position ?? product.position },
    eq(products.id, productId),
  );
  if (!saved) throw new Error('Gagal menyimpan pengaturan');
  return { ok: true, value: saved };
}

/** Hapus produk beserta pilihan, terjemahan, dan daftar fotonya (file foto tetap di media). */
export async function deleteProduct(scope: SiteScope, productId: string): Promise<Product | null> {
  const [removed] = await scope.delete(products, eq(products.id, productId));
  return removed ?? null;
}
