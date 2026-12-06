// Lighthouse CI (BLUEPRINT §11 & §14, ADR 0021): budget performa di pipeline.
// Preset mobile bawaan Lighthouse (HP menengah, jaringan 4G lambat disimulasikan).
// Jalankan lewat `pnpm --filter @allweb/web lighthouse` (seed lokal + build + ukur).
// Chrome: variabel CHROME_PATH (mis. Chromium milik Playwright, lihat docs/testing.md).
const BASE = '4329';
const A = `http://localhost:${BASE}`;
const B = `http://situs-b.localhost:${BASE}`;

module.exports = {
  ci: {
    collect: {
      url: [
        `${A}/`, // Demo A (tema Dasar): semua blok inti
        `${A}/blog`,
        `${A}/blog/memulai-situs-pertama`,
        `${A}/en/`,
        `${B}/`, // Demo B (tema Samudra)
        `http://multiweb.localhost:${BASE}/`, // Multiweb (tema Kode, ADR 0042)
        `http://multicover.localhost:${BASE}/`, // Multicover (tema Torsi)
        `http://multitangki.localhost:${BASE}/`, // Multitangki (tema Baja)
      ],
      startServerCommand: `pnpm exec astro preview --ignore-lock --port ${BASE}`,
      startServerReadyPattern: 'ready in',
      numberOfRuns: 3,
      settings: { chromeFlags: '--headless=new --no-sandbox' },
    },
    assert: {
      // Median dari 3 kali ukur per URL.
      aggregationMethod: 'median-run',
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 0.9 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:seo': ['error', { minScore: 0.9 }],
        // Kesiapan untuk agen/AI browser (GEO, BLUEPRINT §10).
        'categories:agentic-browsing': ['error', { minScore: 0.9 }],
        // Core Web Vitals (target BLUEPRINT §11). INP tidak bisa diukur di lab; TBT = proksinya.
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['error', { maxNumericValue: 200 }],
      },
    },
    // Laporan disimpan lokal (diunggah sebagai artifact CI), tidak ke server publik.
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
