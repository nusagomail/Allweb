// Budget ukuran aset build (tugas Fase 2.5, ADR 0027). Lighthouse hanya mengukur yang dimuat
// tanpa menggulir; island `client:visible` (mis. kalkulator) tidak terukur di sana. Skrip ini
// memeriksa semua JS/CSS hasil build (ukuran gzip) supaya library berat tidak lolos diam-diam.
// Jalankan setelah `pnpm build`: `node scripts/check-bundle.mjs`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIR = new URL('../dist/client/_astro/', import.meta.url);
const KB = 1024;
/** Batas gzip. Runtime Svelte (~18 KB) adalah potongan JS terbesar yang wajar. */
const BUDGET = {
  js: { chunk: 20 * KB, total: 40 * KB },
  css: { chunk: 12 * KB, total: 16 * KB },
};

const files = readdirSync(DIR).filter((f) => f.endsWith('.js') || f.endsWith('.css'));
const sizes = files.map((f) => {
  const gz = gzipSync(readFileSync(join(DIR.pathname, f)), { level: 9 }).length;
  return { file: f, kind: f.endsWith('.js') ? 'js' : 'css', gz };
});

const fmt = (n) => `${(n / KB).toFixed(1)} KB`;
const problems = [];
for (const kind of /** @type {const} */ (['js', 'css'])) {
  const list = sizes.filter((s) => s.kind === kind).sort((a, b) => b.gz - a.gz);
  const total = list.reduce((sum, s) => sum + s.gz, 0);
  console.log(`${kind.toUpperCase()}: total ${fmt(total)} (batas ${fmt(BUDGET[kind].total)})`);
  for (const s of list) {
    console.log(`  ${fmt(s.gz).padStart(9)}  ${s.file}`);
    if (s.gz > BUDGET[kind].chunk)
      problems.push(`${s.file} ${fmt(s.gz)} > batas per file ${fmt(BUDGET[kind].chunk)}`);
  }
  if (total > BUDGET[kind].total)
    problems.push(`total ${kind} ${fmt(total)} > batas ${fmt(BUDGET[kind].total)}`);
}

if (problems.length > 0) {
  console.error(`\nBudget ukuran aset terlampaui:\n- ${problems.join('\n- ')}`);
  console.error('Cek import berat di island (mis. Zod/library di komponen Svelte).');
  process.exit(1);
}
console.log('\nBudget ukuran aset terpenuhi.');
