import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseBlocks } from '@allweb/blocks';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { generatedSeeds } from '../seed/content';
import { INDUSTRY_SITES, industrySeeds } from '../seed/industry';
import { navItemsSchema } from '../src/validation';
import { createTestDb } from './helpers';

const seedDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'seed');

let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ d1, dispose } = await createTestDb());
});
afterEach(async () => {
  await dispose();
});

async function run(file: string, target: D1Database = d1) {
  const sql = readFileSync(join(seedDir, file), 'utf8');
  await target.exec(sql.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
}

describe('seed demo', () => {
  it('file seed sesuai generator (UPDATE_SEED=1 untuk memperbarui)', () => {
    for (const [file, content] of Object.entries({ ...generatedSeeds(), ...industrySeeds() })) {
      const path = join(seedDir, file);
      if (process.env['UPDATE_SEED'] === '1') writeFileSync(path, content);
      expect(readFileSync(path, 'utf8'), file).toBe(content);
    }
  });

  it('seed lokal & staging valid untuk skema (FK, CHECK) dan idempoten', async () => {
    await run('local.sql');
    await run('content-local.sql');
    await run('content-local.sql');
    // Staging = database terpisah (D1 staging).
    const staging = await createTestDb();
    await run('staging.sql', staging.d1);
    await run('content-staging.sql', staging.d1);
    await run('content-staging.sql', staging.d1);
    await run('content-staging-pesisir.sql', staging.d1);
    await run('content-staging-pesisir.sql', staging.d1);

    const count = async (table: string, siteId: string, db = d1) =>
      (
        await db
          .prepare(`SELECT count(*) AS n FROM ${table} WHERE site_id = ?`)
          .bind(siteId)
          .first<{ n: number }>()
      )?.n;
    expect(await count('posts', '00000000-0000-4000-8000-00000000000a')).toBe(14);
    expect(await count('pages', '00000000-0000-4000-8000-00000000000b')).toBe(1);
    expect(await count('posts', '5a000000-0000-4000-8000-000000000001', staging.d1)).toBe(14);
    // Demo kedua (Rumah Pesisir) tidak menghapus konten demo pertama.
    expect(await count('pages', '5a000000-0000-4000-8000-000000000002', staging.d1)).toBe(1);
    expect(await count('domains', '5a000000-0000-4000-8000-000000000002', staging.d1)).toBe(1);
    await staging.dispose();
  });

  it('seed situs ulang menggabung settings, tidak menimpa pengaturan lain', async () => {
    const A = '00000000-0000-4000-8000-00000000000a';
    await run('local.sql');
    await d1
      .prepare(`UPDATE sites SET settings = json_set(settings, '$.contact', json(?)) WHERE id = ?`)
      .bind('{"notifyEmail":"pemilik@example.com"}', A)
      .run();
    await run('local.sql');
    const row = await d1
      .prepare('SELECT settings FROM sites WHERE id = ?')
      .bind(A)
      .first<{ settings: string }>();
    const settings = JSON.parse(row?.settings ?? '{}') as Record<string, unknown>;
    expect(settings['contact']).toEqual({ notifyEmail: 'pemilik@example.com' });
    expect(settings['seo']).toMatchObject({ organization: { legalName: 'PT Contoh Demo' } });
  });

  it('blok semua halaman demo lolos validasi', async () => {
    await run('local.sql');
    await run('content-local.sql');
    const { results } = await d1
      .prepare('SELECT blocks FROM page_translations')
      .all<{ blocks: string }>();
    expect(results.length).toBeGreaterThan(0);
    for (const row of results) {
      expect(parseBlocks(JSON.parse(row.blocks)).issues).toEqual([]);
    }

    const staging = await createTestDb();
    await run('staging.sql', staging.d1);
    await run('content-staging-pesisir.sql', staging.d1);
    const pesisir = await staging.d1
      .prepare('SELECT blocks FROM page_translations')
      .all<{ blocks: string }>();
    expect(pesisir.results).toHaveLength(2);
    for (const row of pesisir.results) {
      expect(parseBlocks(JSON.parse(row.blocks)).issues).toEqual([]);
    }
    await staging.dispose();
  });

  it('situs bisnis Multi…: valid, idempoten, blok lolos validasi, menu & domain per situs', async () => {
    for (const file of ['industry-local.sql', 'industry-staging.sql']) {
      const db = await createTestDb();
      await run(file, db.d1);
      await run(file, db.d1);
      const pages = await db.d1
        .prepare('SELECT site_id, blocks FROM page_translations')
        .all<{ site_id: string; blocks: string }>();
      expect(pages.results).toHaveLength(INDUSTRY_SITES.length * 2);
      for (const row of pages.results) {
        expect(parseBlocks(JSON.parse(row.blocks)).issues).toEqual([]);
      }
      const nav = await db.d1.prepare('SELECT items FROM navigation').all<{ items: string }>();
      expect(nav.results).toHaveLength(INDUSTRY_SITES.length * 4);
      for (const row of nav.results) {
        expect(navItemsSchema.safeParse(JSON.parse(row.items)).success).toBe(true);
      }
      const domains = await db.d1
        .prepare('SELECT hostname FROM domains ORDER BY hostname')
        .all<{ hostname: string }>();
      expect(domains.results.map((d) => d.hostname)).toEqual(
        INDUSTRY_SITES.map((s) =>
          file === 'industry-local.sql'
            ? `${s.alias}.localhost`
            : `${s.alias}-allweb.nusagomail.workers.dev`,
        ).sort(),
      );
      await db.dispose();
    }
  });
});

describe('alamat sementara (Worker Previews)', () => {
  it('apps/web/preview-aliases.json = alias semua situs bisnis', () => {
    const file = join(seedDir, '..', '..', '..', 'apps', 'web', 'preview-aliases.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(INDUSTRY_SITES.map((s) => s.alias));
  });
});
