# Testing

| Jenis              | Alat       | Lokasi                           | Perintah                                    |
| ------------------ | ---------- | -------------------------------- | ------------------------------------------- |
| Unit / integrasi   | Vitest     | `packages/*/test`, `apps/*/test` | `pnpm test` (juga bagian dari `pnpm check`) |
| E2E multi-viewport | Playwright | `apps/web/e2e`, `apps/admin/e2e` | `pnpm test:e2e`                             |

## Vitest

- `packages/db`: D1 lokal lewat Miniflare. Termasuk tes isolasi antar-situs (wajib untuk setiap tabel konten baru).
- `apps/web`: memakai konfigurasi Vite Astro (`getViteConfig`), jadi komponen `.svelte` bisa dirender langsung dengan `svelte/server`.

## Playwright

- Tiga proyek viewport (BLUEPRINT §15): **mobile** (Pixel 7, 412×915), **tablet** (820×1180, layar sentuh), **desktop** (1440×900). Semuanya Chromium.
- Server tes: `astro build` lalu `astro preview` (runtime workerd, sama dengan Cloudflare) di port 4329. `--ignore-lock` dipakai supaya server tetap di foreground; Astro 7 otomatis pindah ke background bila mendeteksi agen AI.
- Setiap halaman wajib dicek: status 200, tidak ada error/404 di console, dan tidak ada scroll horizontal.
- Pertama kali di mesin baru: `pnpm --filter @allweb/web exec playwright install chromium`. Kalau Chromium sudah terpasang di tempat lain, arahkan lewat `PW_CHROMIUM_PATH=/path/ke/chromium`.
- `apps/web/.dev.vars` disalin dari `.dev.vars.example` bila belum ada. Isinya kunci uji Turnstile dan AI palsu untuk chatbot (`AI_TEST_MODE=1`, `AI_PROVIDER=fake`, ADR 0032). Kalau `.dev.vars` lama belum punya baris AI, hapus file itu supaya disalin ulang.
- Hasil gagal tersimpan di `apps/web/test-results/` (diabaikan git). Trace dimatikan secara default; untuk debug jalankan `pnpm test:e2e -- --trace on`.

## Admin (E2E)

- Port 4330. Login Cloudflare Access ditiru: `scripts/e2e-env.mjs` membuat pasangan kunci RSA baru setiap kali jalan, menulis `apps/admin/.dev.vars` (`APP_ENV=test` + JWKS publik) dan `e2e/.auth/key.json` (kunci privat). Keduanya diabaikan git. Tes mengirim token di header `Cf-Access-Jwt-Assertion` (ADR 0014).
- Tes admin juga menjalankan situs publik (port 4329) karena pratinjau & hasil terbit dicek di sana. D1/KV/R2 lokal dipakai bersama kedua app (`.wrangler/state` di root repo, ADR 0015).
- Data: seed lokal yang sama dengan `apps/web` + `e2e/seed-audit.sql`.

Di CI (tugas 8), Vitest berjalan di setiap PR, dan Playwright menyusul di pipeline yang sama.

## Lighthouse CI (budget performa, ADR 0021)

```sh
CHROME_PATH=/path/ke/chrome pnpm --filter @allweb/web lighthouse
```

Skrip ini menjalankan seed lokal, build, `astro preview`, lalu mengukur 5 halaman (Demo A: beranda,
blog, artikel, `/en/`; Demo B bertema Samudra) masing-masing 3 kali dengan preset **mobile**
Lighthouse. Nilai yang dipakai adalah median. Budget ada di `apps/web/lighthouserc.cjs`; job CI
"Lighthouse (HP)" gagal jika ada yang melewati batas:

- skor ≥ 90 untuk performance, accessibility, best-practices, SEO, dan agentic-browsing;
- LCP < 2,5 dtk, CLS < 0,1, TBT < 200 ms. TBT dipakai sebagai pengganti INP, yang tidak bisa
  diukur di lab.

Sebelum Lighthouse, `scripts/check-bundle.mjs` memeriksa ukuran gzip semua JS/CSS hasil build
(JS per file ≤ 20 KB, total ≤ 40 KB; CSS per file ≤ 12 KB, total ≤ 16 KB; ADR 0027), karena
island `client:visible` tidak terukur Lighthouse.

Laporan HTML/JSON tersimpan di `apps/web/.lighthouseci/` (artifact CI `lighthouse-reports`) dan
tidak diunggah ke server publik. Di sandbox Claude, pakai `CHROME_PATH=/opt/pw-browsers/chromium`.
