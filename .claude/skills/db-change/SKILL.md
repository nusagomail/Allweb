---
name: db-change
description: Alur aman mengubah skema database Allweb (Drizzle + Cloudflare D1) — edit schema, generate migrasi, wajib site_id/forSite, tes, terapkan ke staging dulu lalu production dengan izin, rencana rollback. Pakai skill ini setiap kali menambah/mengubah tabel atau kolom, membuat migrasi, menulis query lintas situs, mengubah seed, atau menyentuh packages/db — walaupun pengguna hanya bilang "simpan data X".
---

# Mengubah skema database

Sumber kebenaran: `packages/db/README.md` (baca dulu). Multi-tenant: **satu** D1 untuk semua
situs, jadi kebocoran antar situs adalah risiko utama.

## Aturan

- Setiap tabel konten (termasuk terjemahan & relasi) punya kolom `siteId` (`site_id`). Relasi
  memakai FK komposit `(id, site_id)` supaya database menolak relasi lintas situs. Tes di
  `packages/db/test/content.test.ts` ("SEMUA tabel selain `sites` punya kolom site_id")
  memeriksa ini.
- Query konten selalu lewat `forSite(db, siteId)`. Query lintas tenant **hanya** di
  `packages/db/src/platform.ts`.
- Kolom JSON & input publik divalidasi Zod (`packages/db/src/validation.ts`).
- Perubahan bersifat **maju saja**: D1 tidak punya down-migration. Hindari DROP/RENAME pada data
  yang sudah dipakai; tambah kolom baru (nullable/default) lalu pindahkan data bertahap.

## Langkah

1. Ubah `packages/db/src/schema/` (dan tipe/validasi terkait).
2. `pnpm --filter @allweb/db db:generate --name <nama-singkat>` → `migrations/NNNN_<nama>.sql`.
   Baca SQL-nya: pastikan tidak ada penghapusan tabel/kolom yang tidak disengaja (SQLite sering
   membuat ulang tabel untuk perubahan kolom — cek data ikut tersalin).
3. Tes: tambah/ubah di `packages/db/test/`, jalankan `pnpm --filter @allweb/db test`. Bila seed
   terpengaruh: ubah `seed/content.ts` lalu `UPDATE_SEED=1 pnpm --filter @allweb/db test`.
4. `pnpm check` + E2E (`db:local` menerapkan migrasi ke D1 lokal).
5. **Staging**: migrasi staging diterapkan otomatis oleh Workers Builds `allweb-staging` saat
   merge ke `main` (`wrangler d1 migrations apply DB --remote`). Cek build sukses.
6. **Production**: hanya bersama rilis yang disetujui pemilik (skill `release`); terapkan migrasi
   production **sebelum** memajukan branch `production`.
7. Catat di PR: ringkasan perubahan, dampak pada data lama, dan **rencana rollback** (migrasi
   pembalik, atau D1 Time Travel: `wrangler d1 time-travel restore`).
8. Keputusan skema yang penting → ADR `docs/decisions/NNNN-*.md`; perbarui
   `packages/db/README.md` (struktur skema) dan `docs/PROGRESS.md`.
