/**
 * Akses data yang SELALU dibatasi satu situs (BLUEPRINT §2 prinsip 5).
 *
 * `forSite(db, siteId)` mengembalikan helper yang otomatis menambahkan
 * `site_id = ?` ke setiap SELECT/UPDATE/DELETE dan mengisi `site_id` pada INSERT.
 * Tabel apa pun yang punya kolom `siteId` bisa dipakai.
 */
import { and, count, eq, type SQL } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import type { Db } from './client';
import type { SiteId } from './ids';

export type SiteScopedTable = SQLiteTable & { siteId: SQLiteColumn };

type Insert<T extends SiteScopedTable> = T['$inferInsert'];
type Select<T extends SiteScopedTable> = T['$inferSelect'];
/** Nilai insert tanpa siteId (diisi otomatis). */
export type ScopedInsert<T extends SiteScopedTable> = Omit<Insert<T>, 'siteId'>;
/** Opsi daftar: urutan dan paginasi. */
export interface FindManyOptions {
  orderBy?: SQL | SQL[];
  limit?: number;
  offset?: number;
}
/**
 * Nilai update: siteId tidak boleh diubah. Nilai boleh berupa ekspresi SQL, mis.
 * `sql\`${table.stock} - 1\`` untuk perubahan atomik.
 */
export type ScopedUpdate<T extends SiteScopedTable> = {
  [K in keyof Omit<Insert<T>, 'siteId'>]?: Omit<Insert<T>, 'siteId'>[K] | SQL;
};

export function forSite(db: Db, siteId: SiteId) {
  if (!siteId) throw new Error('forSite: siteId wajib diisi');

  const scope = (table: SiteScopedTable, where?: SQL): SQL => {
    const bySite = eq(table.siteId, siteId);
    return where ? (and(bySite, where) ?? bySite) : bySite;
  };

  return {
    siteId,

    async findMany<T extends SiteScopedTable>(
      table: T,
      where?: SQL,
      options: FindManyOptions = {},
    ): Promise<Select<T>[]> {
      const orderBy = options.orderBy === undefined ? [] : [options.orderBy].flat();
      let query = db
        .select()
        .from(table as SQLiteTable)
        .where(scope(table, where))
        .orderBy(...orderBy)
        .$dynamic();
      if (options.limit !== undefined) query = query.limit(options.limit);
      if (options.offset !== undefined) query = query.offset(options.offset);
      return await query;
    },

    async count(table: SiteScopedTable, where?: SQL): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(table as SQLiteTable)
        .where(scope(table, where));
      return row?.n ?? 0;
    },

    async findFirst<T extends SiteScopedTable>(table: T, where?: SQL): Promise<Select<T> | null> {
      const rows = await db
        .select()
        .from(table as SQLiteTable)
        .where(scope(table, where))
        .limit(1);
      return (rows[0] as Select<T> | undefined) ?? null;
    },

    async insert<T extends SiteScopedTable>(
      table: T,
      values: ScopedInsert<T> | ScopedInsert<T>[],
    ): Promise<Select<T>[]> {
      const list = (Array.isArray(values) ? values : [values]).map(
        // siteId ditaruh terakhir supaya tidak bisa ditimpa dari input.
        (v) => ({ ...v, siteId }) as Insert<T>,
      );
      return await db.insert(table).values(list).returning();
    },

    async update<T extends SiteScopedTable>(
      table: T,
      set: ScopedUpdate<T>,
      where?: SQL,
    ): Promise<Select<T>[]> {
      // siteId dibuang dari input supaya data tidak bisa dipindah ke situs lain.
      const safeSet: Record<string, unknown> = { ...set };
      delete safeSet['siteId'];
      return await db.update(table).set(safeSet).where(scope(table, where)).returning();
    },

    async delete<T extends SiteScopedTable>(table: T, where?: SQL): Promise<Select<T>[]> {
      return await db.delete(table).where(scope(table, where)).returning();
    },
  };
}

export type SiteScope = ReturnType<typeof forSite>;
