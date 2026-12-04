# 0014 — Fondasi dashboard admin

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §11 & §12, WORKPLAN Fase 1 tugas 12, ADR 0002 (dark mode), ADR 0012 (CSP)

## Konteks

Admin adalah Worker terpisah yang dilindungi Cloudflare Access. Tugas 12 membangun
fondasinya: layout responsif, dark mode, verifikasi JWT Access, pemilih situs, audit log.
Admin harus bisa dites end-to-end tanpa melewati Cloudflare Access sungguhan.

## Keputusan

1. **Verifikasi JWT di setiap request** (`@allweb/auth`), gagal tertutup: tanpa konfigurasi
   atau token valid → 403. Respons admin selalu `cache-control: no-store`,
   `x-robots-tag: noindex, nofollow`, dan security headers yang sama dengan situs publik.
   CSP admin berbasis hash (fitur `security.csp` Astro), hanya sumber dari origin sendiri.
2. **Request yang mengubah data (non-GET) wajib `Origin` = origin admin** (lapis CSRF di atas
   cookie Access). Path "kembali" setelah form hanya path lokal (cegah open redirect).
3. **Mode warna admin dari cookie, dirender server.** Berbeda dengan situs publik (ADR 0002),
   halaman admin tidak pernah di-cache, jadi cookie `admin_theme` (`light`/`dark`; tidak ada =
   ikuti perangkat) langsung dipasang di `<html data-theme>`. Tanpa JavaScript, tanpa flash.
   Tombol pilihan memakai form POST `/theme`.
4. **Pemilih situs berbasis URL**: `/` = semua situs, `/sites/<slug>/…` = satu situs.
   Dropdown memakai `<details>` (tanpa JS). Menu per situs mengikuti BLUEPRINT §12; menu yang
   belum dibuat ditandai "segera".
5. **Audit log**: `recordAudit()` (validasi Zod, aktor dari identitas Access, bukan dari form)
   dan `listAuditLog()` di `packages/db/src/platform.ts`. `siteId: null` = aksi platform.
   Helper `audit()` di admin dipakai oleh fitur-fitur berikutnya (tugas 13–16).
6. **Login untuk tes E2E**: `testKeysFromEnv()` menerima JWKS lokal dari `ACCESS_TEST_JWKS`
   **hanya** bila `APP_ENV=test`. `APP_ENV` diatur di `wrangler.jsonc` (production, staging,
   preview), jadi di Cloudflare kunci tes tidak pernah dipakai. Pasangan kunci dibuat baru
   setiap kali tes berjalan dan tidak pernah disimpan di repo.

## Konsekuensi

- Svelte belum dipakai di admin (tidak ada interaksi yang membutuhkannya); `svelte-check`
  dikembalikan ke `typecheck` saat komponen Svelte pertama ditambahkan (editor, tugas 13).
- Tes E2E admin berjalan di port 4330 setelah tes situs publik (`pnpm test:e2e`).
