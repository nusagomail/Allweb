// Alamat sementara situs bisnis (ADR 0042): setiap build branch `main` di Workers Builds juga
// membuat/memperbarui Preview bernama `<alias>` → `<alias>-allweb.nusagomail.workers.dev`,
// memakai kode `main` terbaru dan resource STAGING (blok `previews` di wrangler.jsonc).
// Dipanggil oleh deploy command Preview `main` Worker `allweb`:
//   npx wrangler preview && node scripts/preview-aliases.mjs
// Daftar alias: preview-aliases.json (= `alias` di packages/db/seed/industry.ts, dicek tes).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const branch = process.env.WORKERS_CI_BRANCH ?? '';
if (branch !== 'main') {
  console.log(`preview-aliases: dilewati (branch "${branch}")`);
  process.exit(0);
}
const aliases = JSON.parse(
  readFileSync(new URL('../preview-aliases.json', import.meta.url), 'utf8'),
);
for (const alias of aliases) {
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(alias)) throw new Error(`alias tidak valid: ${alias}`);
  console.log(`preview-aliases: ${alias}`);
  execFileSync('npx', ['wrangler', 'preview', '--name', alias], { stdio: 'inherit' });
}
