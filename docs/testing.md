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
- Hasil gagal tersimpan di `apps/web/test-results/` (diabaikan git). Trace dimatikan secara default; untuk debug jalankan `pnpm test:e2e -- --trace on`.

## Admin (E2E)

- Port 4330. Login Cloudflare Access ditiru: `scripts/e2e-env.mjs` membuat pasangan kunci RSA baru setiap kali jalan, menulis `apps/admin/.dev.vars` (`APP_ENV=test` + JWKS publik) dan `e2e/.auth/key.json` (kunci privat). Keduanya diabaikan git. Tes mengirim token di header `Cf-Access-Jwt-Assertion` (ADR 0014).
- Tes admin juga menjalankan situs publik (port 4329) karena pratinjau & hasil terbit dicek di sana. D1/KV/R2 lokal dipakai bersama kedua app (`.wrangler/state` di root repo, ADR 0015).
- Data: seed lokal yang sama dengan `apps/web` + `e2e/seed-audit.sql`.

Di CI (tugas 8), Vitest berjalan di setiap PR, dan Playwright menyusul di pipeline yang sama.
