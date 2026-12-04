# Progres

## Fase 0 — Setup

- [x] 1. Setup skills: disetujui & terpasang (lihat `docs/skills-inventory.md`)
- [x] 2. Monorepo: pnpm workspaces, TypeScript 6.0 strict, ESLint (typed), Prettier, struktur folder §4, ADR 0001–0004
- [x] 3. CLAUDE.md: konvensi ringkas (merujuk BLUEPRINT, WORKPLAN, ADR)
- [x] 4. Kerangka apps/web & apps/admin: Astro 7 SSR + Svelte 5 + @astrojs/cloudflare 14, halaman hello + island; dev & preview (workerd) jalan; ukuran Worker ±141 KiB gzip
- [x] 5. Resource Cloudflare: D1, R2, KV untuk staging & production (lokasi APAC), binding `DB`/`MEDIA`/`CACHE` + `APP_ENV` di wrangler.jsonc kedua app; Workers Builds `allweb` diarahkan ke `apps/web`
- [x] 6. packages/db: Drizzle + D1, migrasi `0000_init` (sites, domains) diterapkan ke staging & production, helper `forSite()` yang mewajibkan siteId, 15 tes (D1 lokal via Miniflare) termasuk isolasi antar-situs
- [x] 7. Testing: Vitest (`pnpm test`, masuk `pnpm check`) + Playwright E2E 3 viewport HP/tablet/desktop (`pnpm test:e2e`, build produksi di workerd); tes contoh: render island Svelte & halaman utama (status 200, hidrasi island, tanpa error/404, tanpa scroll horizontal). Panduan: `docs/testing.md`
- [x] 8. CI/CD: GitHub Actions (format, typecheck, lint, tes, build, E2E 3 viewport) di setiap PR; preview per PR (Workers Builds, resource staging); merge ke `main` → Worker `allweb-staging` otomatis (migrasi D1 staging dulu); production hanya dari branch `production` setelah pemilik setuju (ADR 0005)
- [x] 9. Review fase: laporan `docs/reviews/fase-0.md`; admin staging online di balik Cloudflare Access + verifikasi JWT (`@allweb/auth`); staging web & admin dicek pemilik (2026-12-03) ✅

**Fase 0 selesai.**

## Fase 1 — Fondasi

- [x] 1. Tenant resolver (`@allweb/core`): hostname → situs (memori isolate 30 dtk → KV 5 mnt → D1; "tidak ditemukan" di-cache 60 dtk), `www.` → 301, situs tak dikenal/nonaktif → 404 generik, `content_version` per situs di KV. Middleware `apps/web`. 11 tes unit + E2E multi-tenant (2 situs demo di `localhost` & `situs-b.localhost`). Seed: `packages/db/seed/` (lokal & staging)
- [x] 2. Skema konten: 14 tabel (migrasi `0001_content`), semua ber-`site_id`, FK komposit `(id, site_id)` mencegah relasi lintas situs di tingkat database, validasi Zod untuk JSON & input publik; 15 tes baru. Production: migrasi diterapkan saat rilis berikutnya
- [x] 3. i18n inti: routing per situs (`/` = bahasa default situs, `/<kode>/` = bahasa lain, prefix default → 301), kamus UI id/en ber-tipe ketat, `t()`, `localizePath`/`localeAlternates`, 404 berbahasa sesuai; ADR 0006; 10 tes unit + 5 skenario E2E
- [x] 4. Sistem tema: kontrak `defineTheme` (token warna light/dark, font, radius, lebar) di `@allweb/core/theme`, tema `_base` (`themes/_base`, paket `@allweb/theme-base`) dengan `BaseLayout`, registry statis `apps/web/src/themes/registry.ts` (slug tak dikenal → `_base`), dark mode tanpa flash (CSS `prefers-color-scheme` + skrip inline pembaca cookie `theme`, hash CSP siap untuk ADR 0003), tombol Sistem/Terang/Gelap (island Svelte `@allweb/ui`, `client:idle`). Tes: kontras WCAG AA otomatis untuk setiap tema terdaftar, hash skrip, 4 skenario E2E × 3 viewport
- [x] 5. Sistem blok: `@allweb/blocks` berisi schema Zod 13 blok inti (amplop `{id,type,v,data}`), `parseBlocks` toleran (blok rusak dilewati), rich text Tiptap → HTML aman, tautan & embed dengan allowlist, JSON-LD FAQPage. 13 komponen render di `themes/_base/blocks/` plus fallback per blok di registry. Beranda sementara menampilkan contoh semua blok (`@allweb/blocks/demo`). ADR 0007; 35 tes unit + 6 skenario E2E × 3 viewport. Tema `_base` kini punya `astro check` sendiri
- [x] 6. Halaman & blog publik: halaman dari D1 (`/`, `/<slug>`), modul `@allweb/module-blog` (daftar + paginasi, detail, kategori, tag, artikel terjadwal, hanya situs dengan `modules.blog`), template tema `_base` (`templates/`), blok `post_list` berisi artikel sungguhan, media disajikan dari R2 di `/media/<siteId>/…` dengan header aman, pemilih bahasa hanya untuk terjemahan yang ada, `forSite` mendukung urutan/paginasi/count. Konten demo dihasilkan dari `seed/content.ts`. ADR 0008; tes unit core/blog/db + 18 skenario E2E baru × 3 viewport. Catatan: menu navigasi dari database menyusul bersama admin navigasi (tugas 15)
- [x] 7. Kontak: modul `@allweb/module-contact` (validasi Zod, honeypot, Turnstile, rate limit 5/menit per situs+IP, simpan ke `contact_messages` tanpa IP, email notifikasi lewat Cloudflare Email Service), endpoint `POST /api/contact` (redirect 303 kembali ke form dengan pesan status id/en), form di tema `_base` tanpa island. ADR 0009; 25 tes unit + 7 skenario E2E × 3 viewport. **Menunggu pemilik:** widget Turnstile sungguhan + domain email (lihat `docs/deploy.md`); sampai saat itu staging memakai kunci uji Turnstile dan email belum dikirim (pesan tetap tersimpan)
- [x] 8. SEO: meta per halaman (title, description, canonical ke domain utama, hreflang + x-default, Open Graph, Twitter card), JSON-LD (WebSite, Organization/LocalBusiness, BreadcrumbList, BlogPosting, FAQPage), `robots.txt` dinamis dengan kebijakan bot AI per situs (default pilih-pilih), sitemap indeks + per bahasa, gambar OG otomatis PNG (resvg wasm, font Inter subset), redirect dari tabel `redirects` + garis miring di akhir → 301, file kunci & klien IndexNow (dipanggil saat publish di admin nanti). Hanya production yang diindeks; staging/preview `noindex`. ADR 0010; tes unit core/blog + 10 skenario E2E baru × 3 viewport
- [x] 9. GEO: `llms.txt` dinamis per domain & bahasa (`/llms.txt`, `/<kode>/llms.txt`; format llmstxt.org) berisi ringkasan situs, info bisnis (E-E-A-T), halaman publik, artikel terbaru, sitemap & versi bahasa lain; artikel menampilkan ringkasan berlabel (dari `excerpt`), tanggal "Diperbarui", FAQ, dan profil penulis (`rel="me"`); JSON-LD `Person` penulis lengkap (`sameAs`, `description`, `image`). Seed demo berisi deskripsi & data bisnis (seed situs kini menggabung `settings`, tidak menimpa). ADR 0011; tes unit core/blog/db + 5 skenario E2E × 3 viewport. Catatan: pengaturan crawler AI di Cloudflare menyusul saat domain production disambungkan
- [x] 10. Keamanan publik: CSP berbasis hash tanpa `unsafe-inline` (fitur `security.csp` Astro + hash skrip mode warna & CSS tema; sumber diizinkan: origin sendiri, Turnstile, embed allowlist), security headers di semua respons lewat middleware (`frame-ancestors 'none'`, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP, HSTS khusus HTTPS), body form kontak dibatasi 16 KB saat dibaca (termasuk chunked), path terlalu panjang → 404, embed & galeri tanpa atribut `style`. ADR 0012; tes unit core + 13 skenario E2E × 3 viewport (termasuk tidak ada pelanggaran CSP di browser dan skrip sisipan diblokir)
- [x] 11. Edge cache HTML (Cache API): key = hostname + path (dengan locale) + `content_version` + build id; parameter pelacak diabaikan, parameter lain/API/OG/media/404 dilewati; TTL edge maks 1 hari dan dipotong sampai jadwal terbit berikutnya; browser `max-age=0, must-revalidate`; security headers tetap dipasang di HIT. Hanya aktif di domain sendiri (bukan workers.dev). ADR 0013; tes unit core/blog + 4 skenario E2E × 3 viewport
- [x] 12. Admin: fondasi: layout responsif (HP/tablet/desktop) tanpa JavaScript, mode terang/gelap/sistem disimpan di cookie & dirender server (tanpa flash), verifikasi JWT Access di setiap request (gagal tertutup) + cek Origin untuk form + security headers/CSP hash + `no-store`/`noindex`, pemilih situs (`/` semua situs, `/sites/<slug>/`) dengan menu per situs, audit log (`recordAudit`/`listAuditLog`, halaman aktivitas gabungan & per situs). Tes E2E admin pakai kunci tes lokal yang dibuat ulang tiap jalan. ADR 0014; tes unit db/auth + 7 skenario E2E × 3 viewport
- [ ] 13. Admin: block editor halaman

## Keputusan pemilik (2026-12-03)

- Repo: `nusagomail/Allweb`.
- Islands & admin UI: **Svelte** (BLUEPRINT §16 no.1).
- Domain admin: `*.workers.dev` untuk Fase 0, `admin.<domain-utama>` di Fase 1 (§16 no.4).
- Paket Cloudflare Workers Paid disetujui.
- Alur kerja: satu PR per tugas dari branch sesi; Claude boleh merge sendiri jika pemeriksaan lolos.
- Dark mode: CSS `prefers-color-scheme` + skrip kecil pembaca cookie (bukan render server), agar kompatibel dengan edge cache. → ADR 0002.
- CSP berbasis hash (bukan nonce), agar kompatibel dengan edge cache. → ADR 0003.
- Skill dipasang permanen di scope project (repo).
- Email notifikasi: **Cloudflare Email Service** (BLUEPRINT §16 no.2). → ADR 0009.
- Bot AI default: **pilih-pilih** (pencari AI boleh, pelatih model dilarang; BLUEPRINT §16 no.5). → ADR 0010.
