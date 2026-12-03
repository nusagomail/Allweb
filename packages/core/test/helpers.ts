import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createDb, type Db } from '@allweb/db';
import { Miniflare } from 'miniflare';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');

/** D1 + KV sungguhan (workerd via Miniflare), migrasi diterapkan. */
export async function createTestEnv(): Promise<{
  db: Db;
  kv: KVNamespace;
  dispose: () => Promise<void>;
}> {
  const mf = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response(null); } }',
    compatibilityDate: '2026-07-01',
    d1Databases: { DB: 'test-db' },
    kvNamespaces: ['CACHE'],
  });
  const d1 = await mf.getD1Database('DB');
  for (const file of readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const statements = readFileSync(join(migrationsDir, file), 'utf8')
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    await d1.batch(statements.map((s) => d1.prepare(s)));
  }
  const kv = await mf.getKVNamespace('CACHE');
  return {
    // Binding Miniflare kompatibel dengan tipe Workers, tetapi deklarasi kelasnya dari paket lain.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    db: createDb(d1),
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    kv: kv as unknown as KVNamespace,
    dispose: () => mf.dispose(),
  };
}
