import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import type { SiteId } from './ids';

// Semua timestamp disimpan sebagai epoch milidetik (UTC).
const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdate(() => new Date());

export const SITE_STATUSES = ['draft', 'active', 'disabled'] as const;
export type SiteStatus = (typeof SITE_STATUSES)[number];

/** Pengaturan umum situs (logo, kontak, sosial, analytics, dll.). Diperluas di Fase 1. */
export type SiteSettings = Record<string, unknown>;
/** Feature flags modul per situs, mis. { blog: true, contact: true }. */
export type SiteModules = Partial<Record<string, boolean>>;

/**
 * Tabel tenant. Satu baris = satu website. (BLUEPRINT §6)
 * Bukan tabel konten, jadi tidak punya site_id; aksesnya hanya lewat `platform.ts`.
 */
export const sites = sqliteTable(
  'sites',
  {
    id: text('id').$type<SiteId>().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    themeSlug: text('theme_slug').notNull().default('_base'),
    defaultLocale: text('default_locale').notNull().default('id'),
    enabledLocales: text('enabled_locales', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'["id","en"]'`),
    status: text('status', { enum: SITE_STATUSES }).notNull().default('draft'),
    settings: text('settings', { mode: 'json' })
      .$type<SiteSettings>()
      .notNull()
      .default(sql`'{}'`),
    modules: text('modules', { mode: 'json' })
      .$type<SiteModules>()
      .notNull()
      .default(sql`'{}'`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check('sites_slug_format', sql`${t.slug} <> '' AND ${t.slug} NOT GLOB '*[^a-z0-9-]*'`)],
);

/** Domain milik situs. Hostname disimpan lowercase dan unik secara global. */
export const domains = sqliteTable(
  'domains',
  {
    id: text('id').primaryKey(),
    siteId: text('site_id')
      .$type<SiteId>()
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    hostname: text('hostname').notNull().unique(),
    isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('domains_site_id_idx').on(t.siteId),
    // Maksimal satu domain utama per situs.
    uniqueIndex('domains_one_primary_per_site')
      .on(t.siteId)
      .where(sql`${t.isPrimary} = 1`),
    check('domains_hostname_lowercase', sql`${t.hostname} = lower(${t.hostname})`),
  ],
);

export type Site = typeof sites.$inferSelect;
export type NewSite = typeof sites.$inferInsert;
export type Domain = typeof domains.$inferSelect;
export type NewDomain = typeof domains.$inferInsert;
