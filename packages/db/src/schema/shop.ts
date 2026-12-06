/**
 * Toko online: data produk (WORKPLAN Fase 4 tugas 2, ADR 0034). Keranjang, pesanan, dan
 * pembayaran menyusul (tugas 3–4).
 * - Semua tabel ber-`site_id`; relasi memakai FK komposit `(id, site_id)` (seperti konten).
 * - Harga = bilangan bulat dalam satuan terkecil mata uang situs (IDR → rupiah). Tidak pernah
 *   float, supaya total pesanan & pembayaran tidak meleset.
 * - Setiap produk punya ≥1 varian (produk tanpa pilihan = satu varian tanpa nama). Harga & stok
 *   ada di varian. `stock` NULL = stok tidak dilacak (selalu tersedia).
 * - Gambar produk lewat `product_media` (urutan; yang pertama = sampul). FK ke media RESTRICT:
 *   media yang dipakai produk tidak bisa dihapus.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { createdAt, updatedAt } from './columns';
import { LOCALES, media, PUBLISH_STATUSES, type LocalizedText, type RichTextDoc } from './content';
import { localeCheck, siteId, slugCheck } from './helpers';

export const products = sqliteTable(
  'products',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    slug: text('slug').notNull(),
    status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
    /** Urutan tampil di katalog (kecil dulu), lalu terbaru. */
    position: integer('position').notNull().default(0),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('products_id_site').on(t.id, t.siteId),
    uniqueIndex('products_site_slug').on(t.siteId, t.slug),
    index('products_site_status_position_idx').on(t.siteId, t.status, t.position),
    slugCheck('products_slug_format', t.slug),
    check('products_status', sql`${t.status} IN ('draft', 'published')`),
  ],
);

export const productTranslations = sqliteTable(
  'product_translations',
  {
    productId: text('product_id').notNull(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    name: text('name').notNull(),
    /** Ringkasan 1–2 kalimat (kartu katalog, meta description cadangan). */
    summary: text('summary'),
    description: text('description', { mode: 'json' })
      .$type<RichTextDoc>()
      .notNull()
      .default(sql`'{"type":"doc","content":[]}'`),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.locale] }),
    foreignKey({
      columns: [t.productId, t.siteId],
      foreignColumns: [products.id, products.siteId],
    }).onDelete('cascade'),
    index('product_translations_site_idx').on(t.siteId),
    localeCheck('product_translations_locale', t.locale),
  ],
);

export const productVariants = sqliteTable(
  'product_variants',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    productId: text('product_id').notNull(),
    /** Nama pilihan per bahasa, mis. { id: 'Merah · L' }. Kosong untuk varian tunggal. */
    name: text('name', { mode: 'json' })
      .$type<LocalizedText>()
      .notNull()
      .default(sql`'{}'`),
    sku: text('sku'),
    price: integer('price').notNull(),
    /** Harga coret (sebelum diskon); harus lebih tinggi dari `price`. */
    compareAtPrice: integer('compare_at_price'),
    /** NULL = stok tidak dilacak. */
    stock: integer('stock'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('product_variants_id_site').on(t.id, t.siteId),
    uniqueIndex('product_variants_site_sku')
      .on(t.siteId, t.sku)
      .where(sql`${t.sku} IS NOT NULL`),
    index('product_variants_product_idx').on(t.siteId, t.productId, t.position),
    foreignKey({
      columns: [t.productId, t.siteId],
      foreignColumns: [products.id, products.siteId],
    }).onDelete('cascade'),
    check('product_variants_price', sql`${t.price} >= 0`),
    check(
      'product_variants_compare_at',
      sql`${t.compareAtPrice} IS NULL OR ${t.compareAtPrice} > ${t.price}`,
    ),
    check('product_variants_stock', sql`${t.stock} IS NULL OR ${t.stock} >= 0`),
    check('product_variants_sku', sql`${t.sku} IS NULL OR length(${t.sku}) BETWEEN 1 AND 64`),
  ],
);

export const productMedia = sqliteTable(
  'product_media',
  {
    productId: text('product_id').notNull(),
    siteId: siteId(),
    mediaId: text('media_id').notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.mediaId] }),
    index('product_media_site_media_idx').on(t.siteId, t.mediaId),
    foreignKey({
      columns: [t.productId, t.siteId],
      foreignColumns: [products.id, products.siteId],
    }).onDelete('cascade'),
    foreignKey({ columns: [t.mediaId, t.siteId], foreignColumns: [media.id, media.siteId] }),
  ],
);

export type Product = typeof products.$inferSelect;
export type ProductTranslation = typeof productTranslations.$inferSelect;
export type ProductVariant = typeof productVariants.$inferSelect;
export type ProductMedia = typeof productMedia.$inferSelect;
