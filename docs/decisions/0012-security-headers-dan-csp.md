# 0012 — Security headers & CSP situs publik

- Status: diterima
- Tanggal: 2026-12-03
- Terkait: BLUEPRINT §5 langkah 6 & §11, ADR 0002 (dark mode), ADR 0003 (CSP berbasis hash)

## Konteks

BLUEPRINT §11 meminta CSP ketat, HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, dan `frame-ancestors`. ADR 0003 memilih hash (bukan nonce) supaya
HTML bisa di-cache di edge (tugas 11). Halaman memuat skrip inline milik Astro (runtime
island), skrip mode warna (ADR 0002), dan `<style>` token warna tema.

## Keputusan

1. **CSP berbasis hash memakai fitur bawaan Astro 7 (`security.csp`)**, bukan buatan sendiri.
   Astro menghitung hash untuk skrip & gaya yang dibuatnya; adapter Cloudflare mengirimnya
   sebagai **header** `Content-Security-Policy`. Kita menambahkan:
   - hash skrip mode warna (konstanta di `@allweb/core`, dicek tes);
   - hash `<style>` token tema, didaftarkan halaman lewat `Astro.csp.insertStyleHash()`
     **sebelum** render (header terkirim sebelum layout berjalan);
   - direktif sumber (`@allweb/core/security`): `default-src 'self'`, gambar/media/font dari
     origin sendiri, Turnstile (`challenges.cloudflare.com`) untuk skrip/iframe/koneksi,
     iframe embed hanya dari `EMBED_ORIGINS` (YouTube nocookie, Vimeo, Google Maps),
     `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
   - **Tanpa `unsafe-inline` / `unsafe-eval`.** Atribut `style="…"` tidak dipakai (embed &
     galeri memakai atribut `data-*` + CSS). Shiki (gaya inline) dimatikan; tidak ada Markdown.
2. **Middleware menambahkan security headers ke SEMUA respons** (halaman, 404, redirect,
   robots/sitemap/llms, OG, media, situs tak dikenal):
   - CSP kedua `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`, **ditambahkan**
     (dipisah koma) sehingga CSP Astro dan CSP khusus `/media` tetap utuh; browser menegakkan
     keduanya.
   - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
     `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (kamera, mikrofon,
     lokasi, pembayaran, USB, dll. dimatikan), `Cross-Origin-Opener-Policy: same-origin`.
   - **HSTS `max-age=31536000` hanya lewat HTTPS, tanpa `includeSubDomains`/`preload`**:
     subdomain domain pelanggan belum tentu HTTPS. Bisa diperketat per domain nanti.
   - Header lain yang sudah diatur rute tidak ditimpa.
3. **Validasi input**: body form kontak dibatasi 16 KB saat dibaca (tidak percaya
   `Content-Length`; upload chunked ikut dihitung); path > 1024 karakter langsung 404 sebelum
   menyentuh database. Input publik lain sudah tervalidasi Zod / allowlist (ADR 0007–0011).
4. **Sanitasi konten** tetap seperti sebelumnya: rich text dirender dari JSON dengan allowlist,
   JSON-LD diserialisasi aman, embed dibangun dari ID. CSP menjadi lapis kedua.

## Konsekuensi

- Halaman/layout baru yang merender `<style>` atau `<script>` inline wajib mendaftarkan hash-nya;
  tes E2E "tidak ada pelanggaran CSP" akan gagal kalau lupa.
- CSP tidak aktif di `astro dev` (keterbatasan Astro); diuji lewat build + preview (E2E).
- `<ClientRouter />` Astro tidak didukung bersama CSP; transisi halaman (Fase 2) memakai
  View Transition API bawaan browser.
- Admin (`apps/admin`) mendapat header serupa saat fondasi admin (tugas 12).
