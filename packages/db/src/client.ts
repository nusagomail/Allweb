import { drizzle } from 'drizzle-orm/d1';

import * as schema from './schema';

/** Buat klien Drizzle dari binding D1 (`env.DB`). */
export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Db = ReturnType<typeof createDb>;
