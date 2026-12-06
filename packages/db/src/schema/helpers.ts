// Helper kolom bersama untuk tabel konten (tidak diekspor dari paket).
import { sql } from 'drizzle-orm';
import { check, text } from 'drizzle-orm/sqlite-core';

import type { SiteId } from '../ids';
import { sites } from './tenant';

/** Kolom `site_id` wajib, ikut terhapus bila situsnya dihapus. */
export const siteId = () =>
  text('site_id')
    .$type<SiteId>()
    .notNull()
    .references(() => sites.id, { onDelete: 'cascade' });

export const localeCheck = (name: string, col: unknown) => check(name, sql`${col} IN ('id', 'en')`);

/** Slug URL: huruf kecil, angka, tanda hubung. */
export const slugCheck = (name: string, col: unknown) =>
  check(name, sql`${col} <> '' AND ${col} NOT GLOB '*[^a-z0-9-]*'`);
