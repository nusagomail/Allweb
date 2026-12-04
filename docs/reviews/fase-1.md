# Review Fase 1: Fondasi (2026-12-04)

## Kriteria BLUEPRINT §14

| Kriteria                                                           | Status | Bukti                                                                                                                                                          |
| ------------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant resolver + cache + `content_version`                        | ✅     | `@allweb/core` tenant (memori → KV → D1), tugas 1 & 11                                                                                                         |
| Tema `_base` + 1 tema kedua yang desainnya berbeda jelas           | ✅     | `themes/_base`, `themes/samudra` (ADR 0019)                                                                                                                    |
| Blok inti, halaman, blog, kontak (Turnstile + email notifikasi)    | 🟡     | Semua jalan. Turnstile staging masih kunci uji; email notifikasi menunggu domain pemilik (pesan tetap tersimpan di D1)                                         |
| i18n (id/en), dark/light tanpa flash                               | ✅     | ADR 0002, 0006; E2E                                                                                                                                            |
| SEO lengkap, `llms.txt`, security headers, redirect                | ✅     | ADR 0010–0012                                                                                                                                                  |
| Admin lengkap, dilindungi Access                                   | ✅     | Admin staging di balik Cloudflare Access + verifikasi JWT (ADR 0014). `admin.<domain-utama>` menunggu domain pemilik                                           |
| **Selesai jika:** 2 situs demo di 2 domain, desain berbeda         | ✅     | Demo Staging (`_base`) di `allweb-staging…workers.dev`, Rumah Pesisir (Samudra) di `main-allweb…workers.dev` (ADR 0020)                                        |
| **Selesai jika:** semua konten dikelola dari 1 admin               | ✅     | `allweb-admin-staging…workers.dev`: pemilih situs, editor halaman/blog, inbox gabungan, navigasi, redirect, pengaturan, domain                                 |
| **Selesai jika:** Lighthouse mobile ≥ 90 di semua kategori         | ✅     | Job CI "Lighthouse (HP)" (ADR 0021); skor 96–100                                                                                                               |
| **Selesai jika:** Playwright lulus di 3 viewport                   | ✅     | Job CI "E2E (HP, tablet, desktop)"                                                                                                                             |
| **Selesai jika:** tidak ada query tanpa `site_id` (dicek oleh tes) | ✅     | `forSite()` + tes isolasi (`packages/db/test/db.test.ts`), semua tabel konten ber-`siteId` (`content.test.ts`), **baru:** pemindai kode `tenant-guard.test.ts` |

## Review keamanan

Pemindaian otomatis plugin Claude Security tidak bisa dijalankan di sesi ini (butuh fitur
"workflow" yang belum aktif). Review dilakukan manual atas area berisiko:

| Area                          | Hasil | Catatan                                                                                                                                                                   |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Isolasi antar-situs           | ✅    | Query mentah hanya di `scoped.ts`/`platform.ts`; kini dijaga tes pemindai                                                                                                 |
| Admin: autentikasi            | ✅    | JWT Access diverifikasi di setiap request, gagal tertutup (403) tanpa konfigurasi; mode dev hanya di `astro dev`                                                          |
| Admin: CSRF                   | ✅    | Semua metode selain GET/HEAD wajib `Origin` sama; cookie Access                                                                                                           |
| XSS (`set:html`)              | ✅    | Hanya CSS token tema, skrip mode warna (hash CSP), JSON-LD (`serializeJsonLd` meng-escape `<`, `>`, `&`, U+2028/9), HTML rich text dari renderer allowlist                |
| Tautan & embed                | ✅    | `hrefSchema` hanya `/path`, `#`, http(s), mailto, tel; embed lewat allowlist; redirect hanya path situs atau https                                                        |
| CSP & header                  | ✅    | CSP hash tanpa `unsafe-inline` di web & admin; header keamanan di setiap respons termasuk 404/redirect/HIT cache                                                          |
| Form kontak                   | ✅    | Body ≤ 16 KB, Turnstile, honeypot, rate limit, validasi Zod, IP tidak disimpan, cek Origin Astro                                                                          |
| Media R2                      | ✅    | Key wajib berawalan id situs, hanya tipe aman, `nosniff` + CSP sandbox                                                                                                    |
| Token pratinjau               | ✅    | 32 byte acak, disimpan sebagai hash SHA-256, 15 menit, `no-store` + `noindex` + `no-referrer`, tidak masuk edge cache                                                     |
| Cek domain (fetch dari admin) | ✅    | Hanya hostname tervalidasi, selalu https, tanpa ikut redirect, timeout 5 dtk, hanya admin                                                                                 |
| Secrets di repo               | ✅    | Tidak ada; `.dev.vars` & `.wrangler/` di-ignore; satu-satunya kunci di kode adalah kunci uji publik Turnstile                                                             |
| Dependency (`pnpm audit`)     | ✅    | Temuan hanya di alat pengembangan (undici, ws, sharp via wrangler/miniflare; esbuild via drizzle-kit). Ditambal lewat `overrides` di `pnpm-workspace.yaml`; kini 0 temuan |

Catatan kecil (diterima): `/.well-known/allweb-site` menampilkan id situs (UUID acak, bukan
rahasia) agar admin bisa mengecek koneksi domain (ADR 0018).

## Menunggu pemilik

1. ~~Cek manual staging, lalu terima Fase 1~~ ✅ 2026-12-04.
2. Widget Turnstile sungguhan + secret (`docs/deploy.md`).
3. Domain usaha: email notifikasi (Cloudflare Email Service), `admin.<domain-utama>`, Custom Domain situs.
4. Rilis production hanya atas permintaan pemilik (skill `release`).
5. Opsional: aktifkan fitur workflow Claude Code agar pemindaian Claude Security otomatis bisa dijalankan di sesi berikutnya.

## Keputusan

**Fase 1 diterima** oleh pemilik (2026-12-04): "Sudah cek, Fase 1 OK".
