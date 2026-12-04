/**
 * Tabel konten (BLUEPRINT §6). Aturan:
 * - SEMUA tabel di sini punya `site_id` (juga tabel terjemahan & relasi), supaya `forSite()`
 *   bisa membatasi setiap query.
 * - Referensi antar-tabel memakai foreign key KOMPOSIT `(id, site_id)`, sehingga database
 *   sendiri menolak relasi lintas situs (mis. artikel situs A memakai penulis situs B).
 * - Referensi opsional (cover, avatar, og image, author) memakai ON DELETE RESTRICT:
 *   media/penulis yang masih dipakai tidak bisa dihapus. (SET NULL tidak bisa dipakai karena
 *   ikut mengosongkan site_id.)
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

import type { SiteId } from '../ids';
import { createdAt, updatedAt } from './columns';
import { sites } from './tenant';

// ---- Tipe bersama ----------------------------------------------------------

export const LOCALES = ['id', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
/** Teks pendek multi-bahasa, mis. { id: 'Berita', en: 'News' }. */
export type LocalizedText = Partial<Record<Locale, string>>;

export const PUBLISH_STATUSES = ['draft', 'published'] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];
export const NAV_LOCATIONS = ['header', 'footer'] as const;
export const CONTACT_STATUSES = ['new', 'read', 'archived'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export const REDIRECT_CODES = [301, 302] as const;

/** Blok halaman. Skema per jenis blok ditetapkan di Sistem Blok (Fase 1 tugas 5). */
export interface BlockData {
  type: string;
  [key: string]: unknown;
}
/** Dokumen Tiptap (JSON). Skema detail di blog editor (Fase 1 tugas 14). */
export interface RichTextDoc {
  type: 'doc';
  content?: unknown[];
}
export interface FaqItem {
  question: string;
  answer: string;
}
export interface NavItem {
  label: string;
  href: string;
  children?: NavItem[];
}
/**
 * Versi ukuran sebuah gambar (WebP), dibuat di browser admin saat unggah (ADR 0023).
 * Disimpan di R2 di samping file asli; dipakai untuk `srcset`.
 */
export interface MediaVariant {
  width: number;
  height: number;
  r2Key: string;
  size: number;
}
export interface AuthorLink {
  label: string;
  url: string;
}

// ---- Helper kolom -----------------------------------------------------------

const siteId = () =>
  text('site_id')
    .$type<SiteId>()
    .notNull()
    .references(() => sites.id, { onDelete: 'cascade' });

const localeCheck = (name: string, col: unknown) => check(name, sql`${col} IN ('id', 'en')`);
const slugCheck = (name: string, col: unknown) =>
  check(name, sql`${col} <> '' AND ${col} NOT GLOB '*[^a-z0-9-]*'`);

// ---- Media & penulis --------------------------------------------------------

export const media = sqliteTable(
  'media',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    r2Key: text('r2_key').notNull().unique(),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    width: integer('width'),
    height: integer('height'),
    alt: text('alt', { mode: 'json' })
      .$type<LocalizedText>()
      .notNull()
      .default(sql`'{}'`),
    folder: text('folder').notNull().default(''),
    /** Nama tampilan di admin (bawaan: nama file asli). */
    name: text('name').notNull().default(''),
    /**
     * Titik fokus dalam persen (0–100), dipakai `object-position` saat gambar dipotong.
     * Rentang divalidasi Zod (`mediaUpdateSchema`); CHECK sengaja tidak dipakai supaya migrasi
     * cukup ADD COLUMN tanpa membuat ulang tabel yang dirujuk FK.
     */
    focalX: integer('focal_x').notNull().default(50),
    focalY: integer('focal_y').notNull().default(50),
    variants: text('variants', { mode: 'json' })
      .$type<MediaVariant[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('media_id_site').on(t.id, t.siteId),
    index('media_site_folder_idx').on(t.siteId, t.folder),
    index('media_site_created_idx').on(t.siteId, t.createdAt),
    check('media_size_positive', sql`${t.size} >= 0`),
  ],
);

export const authors = sqliteTable(
  'authors',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    name: text('name').notNull(),
    bio: text('bio', { mode: 'json' })
      .$type<LocalizedText>()
      .notNull()
      .default(sql`'{}'`),
    avatarMediaId: text('avatar_media_id'),
    links: text('links', { mode: 'json' })
      .$type<AuthorLink[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('authors_id_site').on(t.id, t.siteId),
    foreignKey({ columns: [t.avatarMediaId, t.siteId], foreignColumns: [media.id, media.siteId] }),
  ],
);

// ---- Halaman ------------------------------------------------------------------

export const pages = sqliteTable(
  'pages',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    slug: text('slug').notNull(),
    template: text('template').notNull().default('default'),
    status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('pages_id_site').on(t.id, t.siteId),
    // Slug unik per situs ('' tidak boleh; beranda memakai slug 'home').
    uniqueIndex('pages_site_slug').on(t.siteId, t.slug),
    slugCheck('pages_slug_format', t.slug),
    check('pages_status', sql`${t.status} IN ('draft', 'published')`),
  ],
);

export const pageTranslations = sqliteTable(
  'page_translations',
  {
    pageId: text('page_id').notNull(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    title: text('title').notNull(),
    blocks: text('blocks', { mode: 'json' })
      .$type<BlockData[]>()
      .notNull()
      .default(sql`'[]'`),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    ogImageId: text('og_image_id'),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.pageId, t.locale] }),
    foreignKey({
      columns: [t.pageId, t.siteId],
      foreignColumns: [pages.id, pages.siteId],
    }).onDelete('cascade'),
    foreignKey({ columns: [t.ogImageId, t.siteId], foreignColumns: [media.id, media.siteId] }),
    index('page_translations_site_idx').on(t.siteId),
    localeCheck('page_translations_locale', t.locale),
  ],
);

/**
 * Draf terjemahan halaman dari admin (ADR 0015). Situs publik hanya membaca
 * `page_translations`; draf baru tampil setelah "Terbitkan" menyalinnya ke sana.
 * Satu baris per (halaman, bahasa) yang punya perubahan belum terbit.
 */
export const pageDrafts = sqliteTable(
  'page_drafts',
  {
    pageId: text('page_id').notNull(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    title: text('title').notNull(),
    blocks: text('blocks', { mode: 'json' })
      .$type<BlockData[]>()
      .notNull()
      .default(sql`'[]'`),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    /** Email admin terakhir yang menyimpan. */
    updatedBy: text('updated_by').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.pageId, t.locale] }),
    foreignKey({
      columns: [t.pageId, t.siteId],
      foreignColumns: [pages.id, pages.siteId],
    }).onDelete('cascade'),
    index('page_drafts_site_idx').on(t.siteId),
    localeCheck('page_drafts_locale', t.locale),
  ],
);

// ---- Blog -----------------------------------------------------------------------

export const posts = sqliteTable(
  'posts',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    slug: text('slug').notNull(),
    authorId: text('author_id'),
    coverMediaId: text('cover_media_id'),
    status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
    /** Waktu terbit; nilai di masa depan = terjadwal. */
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('posts_id_site').on(t.id, t.siteId),
    uniqueIndex('posts_site_slug').on(t.siteId, t.slug),
    index('posts_site_status_published_idx').on(t.siteId, t.status, t.publishedAt),
    foreignKey({ columns: [t.authorId, t.siteId], foreignColumns: [authors.id, authors.siteId] }),
    foreignKey({ columns: [t.coverMediaId, t.siteId], foreignColumns: [media.id, media.siteId] }),
    slugCheck('posts_slug_format', t.slug),
    check('posts_status', sql`${t.status} IN ('draft', 'published')`),
  ],
);

export const postTranslations = sqliteTable(
  'post_translations',
  {
    postId: text('post_id').notNull(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    title: text('title').notNull(),
    excerpt: text('excerpt'),
    content: text('content', { mode: 'json' })
      .$type<RichTextDoc>()
      .notNull()
      .default(sql`'{"type":"doc","content":[]}'`),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    faq: text('faq', { mode: 'json' })
      .$type<FaqItem[]>()
      .notNull()
      .default(sql`'[]'`),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.locale] }),
    foreignKey({
      columns: [t.postId, t.siteId],
      foreignColumns: [posts.id, posts.siteId],
    }).onDelete('cascade'),
    index('post_translations_site_idx').on(t.siteId),
    localeCheck('post_translations_locale', t.locale),
  ],
);

/**
 * Draf artikel per bahasa (ADR 0016), sama seperti `page_drafts`: situs publik tetap membaca
 * `post_translations` sampai admin menerbitkan.
 */
export const postDrafts = sqliteTable(
  'post_drafts',
  {
    postId: text('post_id').notNull(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    title: text('title').notNull(),
    excerpt: text('excerpt'),
    content: text('content', { mode: 'json' })
      .$type<RichTextDoc>()
      .notNull()
      .default(sql`'{"type":"doc","content":[]}'`),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    faq: text('faq', { mode: 'json' })
      .$type<FaqItem[]>()
      .notNull()
      .default(sql`'[]'`),
    /** Email admin terakhir yang menyimpan. */
    updatedBy: text('updated_by').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.locale] }),
    foreignKey({
      columns: [t.postId, t.siteId],
      foreignColumns: [posts.id, posts.siteId],
    }).onDelete('cascade'),
    index('post_drafts_site_idx').on(t.siteId),
    localeCheck('post_drafts_locale', t.locale),
  ],
);

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    slug: text('slug').notNull(),
    name: text('name', { mode: 'json' }).$type<LocalizedText>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('categories_id_site').on(t.id, t.siteId),
    uniqueIndex('categories_site_slug').on(t.siteId, t.slug),
    slugCheck('categories_slug_format', t.slug),
  ],
);

export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    slug: text('slug').notNull(),
    name: text('name', { mode: 'json' }).$type<LocalizedText>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('tags_id_site').on(t.id, t.siteId),
    uniqueIndex('tags_site_slug').on(t.siteId, t.slug),
    slugCheck('tags_slug_format', t.slug),
  ],
);

export const postCategories = sqliteTable(
  'post_categories',
  {
    postId: text('post_id').notNull(),
    categoryId: text('category_id').notNull(),
    siteId: siteId(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.categoryId] }),
    foreignKey({
      columns: [t.postId, t.siteId],
      foreignColumns: [posts.id, posts.siteId],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.categoryId, t.siteId],
      foreignColumns: [categories.id, categories.siteId],
    }).onDelete('cascade'),
    index('post_categories_category_idx').on(t.categoryId),
  ],
);

export const postTags = sqliteTable(
  'post_tags',
  {
    postId: text('post_id').notNull(),
    tagId: text('tag_id').notNull(),
    siteId: siteId(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.tagId] }),
    foreignKey({
      columns: [t.postId, t.siteId],
      foreignColumns: [posts.id, posts.siteId],
    }).onDelete('cascade'),
    foreignKey({ columns: [t.tagId, t.siteId], foreignColumns: [tags.id, tags.siteId] }).onDelete(
      'cascade',
    ),
    index('post_tags_tag_idx').on(t.tagId),
  ],
);

/**
 * Token pratinjau berumur pendek (ADR 0015, 0016): admin membuatnya, situs publik membacanya
 * untuk merender draf halaman ATAU artikel dengan tema asli. Yang disimpan hanya hash SHA-256
 * token. Tepat satu dari `page_id` / `post_id` terisi.
 */
export const previewTokens = sqliteTable(
  'preview_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    siteId: siteId(),
    pageId: text('page_id'),
    postId: text('post_id'),
    locale: text('locale', { enum: LOCALES }).notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.pageId, t.siteId],
      foreignColumns: [pages.id, pages.siteId],
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.postId, t.siteId],
      foreignColumns: [posts.id, posts.siteId],
    }).onDelete('cascade'),
    index('preview_tokens_site_expires_idx').on(t.siteId, t.expiresAt),
    localeCheck('preview_tokens_locale', t.locale),
    check('preview_tokens_target', sql`(${t.pageId} IS NULL) <> (${t.postId} IS NULL)`),
  ],
);

// ---- Navigasi, redirect, pesan, audit --------------------------------------

export const navigation = sqliteTable(
  'navigation',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    locale: text('locale', { enum: LOCALES }).notNull(),
    location: text('location', { enum: NAV_LOCATIONS }).notNull(),
    items: text('items', { mode: 'json' })
      .$type<NavItem[]>()
      .notNull()
      .default(sql`'[]'`),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('navigation_site_locale_location').on(t.siteId, t.locale, t.location),
    localeCheck('navigation_locale', t.locale),
    check('navigation_location', sql`${t.location} IN ('header', 'footer')`),
  ],
);

export const redirects = sqliteTable(
  'redirects',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    fromPath: text('from_path').notNull(),
    toPath: text('to_path').notNull(),
    code: integer('code').$type<(typeof REDIRECT_CODES)[number]>().notNull().default(301),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('redirects_site_from').on(t.siteId, t.fromPath),
    check('redirects_code', sql`${t.code} IN (301, 302)`),
    check('redirects_from_path', sql`substr(${t.fromPath}, 1, 1) = '/'`),
    check('redirects_not_self', sql`${t.fromPath} <> ${t.toPath}`),
  ],
);

export const contactMessages = sqliteTable(
  'contact_messages',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    message: text('message').notNull(),
    /** Data teknis (locale, halaman asal, dll.). Tanpa IP mentah. */
    meta: text('meta', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'`),
    status: text('status', { enum: CONTACT_STATUSES }).notNull().default('new'),
    createdAt: createdAt(),
  },
  (t) => [
    index('contact_messages_site_status_idx').on(t.siteId, t.status, t.createdAt),
    check('contact_messages_status', sql`${t.status} IN ('new', 'read', 'archived')`),
  ],
);

/**
 * Jejak setiap perubahan dari admin. `site_id` kosong = aksi tingkat platform
 * (mis. membuat situs). Baris audit tetap ada walau situsnya dihapus.
 */
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    actor: text('actor').notNull(),
    siteId: text('site_id')
      .$type<SiteId>()
      .references(() => sites.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    diff: text('diff', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'`),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_site_created_idx').on(t.siteId, t.createdAt),
    index('audit_log_entity_idx').on(t.entity, t.entityId),
  ],
);

export type Media = typeof media.$inferSelect;
export type Author = typeof authors.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type PageTranslation = typeof pageTranslations.$inferSelect;
export type PageDraft = typeof pageDrafts.$inferSelect;
export type PreviewToken = typeof previewTokens.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostTranslation = typeof postTranslations.$inferSelect;
export type PostDraft = typeof postDrafts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type Navigation = typeof navigation.$inferSelect;
export type Redirect = typeof redirects.$inferSelect;
export type ContactMessage = typeof contactMessages.$inferSelect;
export type AuditLogEntry = typeof auditLog.$inferSelect;
