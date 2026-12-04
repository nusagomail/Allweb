/**
 * Penjaga arsitektur (BLUEPRINT §14 Fase 1: "tidak ada query tanpa site_id, dicek oleh tes").
 *
 * Query mentah ke database hanya boleh ada di tiga file `packages/db/src`:
 * `scoped.ts` (`forSite`, selalu memakai siteId), `platform.ts` (query lintas situs yang
 * disengaja) dan `client.ts` (membuat koneksi). Kode lain di apps/, packages/ dan themes/
 * wajib lewat `forSite()` atau fungsi `platform.ts`. Tes ini memindai kode sumber
 * (bukan tes) dan gagal kalau ada query mentah di tempat lain.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SCAN_DIRS = ['apps', 'packages', 'themes'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'test', 'e2e', 'seed', 'migrations', '.astro']);
const EXTENSIONS = /\.(ts|astro|svelte)$/;
const ALLOWED = new Set([
  'packages/db/src/scoped.ts',
  'packages/db/src/platform.ts',
  'packages/db/src/client.ts',
]);

/** Pola query mentah: builder Drizzle pada objek db, SQL mentah D1, atau membuat klien Drizzle. */
const RAW_QUERY_PATTERNS: readonly RegExp[] = [
  /\b\w*[dD]b\s*\.\s*(select|selectDistinct|insert|update|delete|run|all|get|values|batch|query|\$count)\s*[(.]/,
  /\bcreateDb\([^)]*\)\s*\.\s*(select|selectDistinct|insert|update|delete|run|all|get|batch|query|\$count)\b/,
  /\b(env\.DB|d1)\s*\.\s*(prepare|exec|batch|dump)\s*\(/,
  /\bdrizzle\s*\(/,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : sourceFiles(full);
    const isSource =
      EXTENSIONS.test(entry.name) &&
      !entry.name.endsWith('.d.ts') &&
      !/\.(test|spec)\.ts$/.test(entry.name) &&
      !entry.name.startsWith('vitest.config') &&
      entry.name !== 'drizzle.config.ts';
    return isSource ? [full] : [];
  });
}

function violations(): string[] {
  const found: string[] = [];
  for (const dir of SCAN_DIRS) {
    for (const file of sourceFiles(join(ROOT, dir))) {
      const rel = relative(ROOT, file).split('\\').join('/');
      if (ALLOWED.has(rel)) continue;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (RAW_QUERY_PATTERNS.some((p) => p.test(line))) {
            found.push(`${rel}:${String(i + 1)}: ${line.trim()}`);
          }
        });
    }
  }
  return found;
}

describe('penjaga multi-tenant', () => {
  it('memindai cukup banyak file (pemindai tidak diam-diam kosong)', () => {
    const count = SCAN_DIRS.flatMap((d) => sourceFiles(join(ROOT, d))).length;
    expect(count).toBeGreaterThan(100);
  });

  it('pola penjaga mengenali query mentah', () => {
    const samples = [
      'await db.select().from(pages)',
      'const r = await env.DB.prepare("SELECT * FROM pages")',
      'createDb(env.DB).delete(pages)',
      'const x = drizzle(env.DB)',
    ];
    for (const s of samples)
      expect(
        RAW_QUERY_PATTERNS.some((p) => p.test(s)),
        s,
      ).toBe(true);
    expect(RAW_QUERY_PATTERNS.some((p) => p.test('await forSite(db, siteId).select(pages)'))).toBe(
      false,
    );
  });

  it('tidak ada query database mentah di luar forSite()/platform.ts', () => {
    expect(violations()).toEqual([]);
  });
});
