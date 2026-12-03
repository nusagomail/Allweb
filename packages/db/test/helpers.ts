import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Miniflare } from 'miniflare';

import { createDb, type Db } from '../src/client';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** D1 sungguhan (workerd via Miniflare) + semua migrasi diterapkan. */
export async function createTestDb(): Promise<{
  db: Db;
  d1: D1Database;
  dispose: () => Promise<void>;
}> {
  // Miniflare 4 (stabil). Database in-memory, hilang saat dispose().
  const mf = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } }',
    compatibilityDate: '2026-07-01',
    d1Databases: { DB: 'test-db' },
  });
  const d1 = await mf.getD1Database('DB');

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const statements = readFileSync(join(migrationsDir, file), 'utf8')
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    await d1.batch(statements.map((s) => d1.prepare(s)));
  }

  // Binding D1 dari Miniflare kompatibel dengan D1Database Workers, tetapi deklarasi
  // kelasnya berasal dari paket tipe lain sehingga aturan lint ini salah sasaran.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  return { db: createDb(d1), d1, dispose: () => mf.dispose() };
}
