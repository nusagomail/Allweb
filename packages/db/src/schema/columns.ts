import { sql } from 'drizzle-orm';
import { integer } from 'drizzle-orm/sqlite-core';

// Semua timestamp disimpan sebagai epoch milidetik (UTC).
export const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
export const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdate(() => new Date());
