# 0015 — Editor halaman: draf, pratinjau, terbit

- Status: diterima (butir 3 tentang teks polos digantikan Tiptap di ADR 0016)
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §7 & §12, WORKPLAN Fase 1 tugas 13, ADR 0007 (format blok), ADR 0013 (edge cache), ADR 0014 (admin)

## Konteks

Admin harus bisa menambah, mengurutkan, dan mengedit blok halaman per bahasa dengan alur
Draft → Preview (tema asli) → Publish. Mengedit halaman yang sudah terbit tidak boleh langsung
mengubah situs publik. Pratinjau harus memakai tema asli, padahal admin dan situs publik
adalah dua Worker terpisah.

## Keputusan

1. **Tabel `page_drafts`** (per halaman + bahasa, punya `site_id`, FK komposit). Situs publik
   tetap hanya membaca `page_translations`. "Terbitkan" memvalidasi ulang lalu menyalin semua
   draf halaman ke `page_translations`, menandai halaman terbit, dan menghapus drafnya.
   Langkahnya idempoten. Setelah terbit admin menaikkan `content_version` (edge cache lama
   tidak terpakai) dan, khusus production, mengirim URL ke IndexNow di latar belakang.
2. **Validasi tetap di server**: setiap blok lewat `parseBlock()` (schema Zod, ADR 0007),
   ID blok unik, dan setiap `mediaId` harus milik situs itu. Draf yang tidak valid ditolak
   (422) dengan daftar kesalahan per blok/field.
3. **Editor = island Svelte** (`client:load`). Formulir dibangun dari `BLOCK_FORMS`
   (`@allweb/blocks/fields`): label berbahasa Indonesia dan jenis isian per field. Tes
   memastikan field formulir sama persis dengan schema, jadi blok baru tidak bisa lupa formulir.
   Blok teks (`rich_text`) sementara diedit sebagai teks biasa (paragraf); teks berformat
   ditampilkan hanya-baca sampai pengguna sengaja mengubahnya. Editor lengkap (Tiptap) datang
   di tugas 14.
4. **Pratinjau lewat token di D1** (`preview_tokens`): admin membuat token acak 256-bit
   (hanya hash SHA-256 yang disimpan, berlaku 15 menit) lalu mengalihkan ke
   `https://<domain utama>/preview/<token>`. Situs publik mencocokkan token **dengan situs
   dari hostname** (token situs A tidak berlaku di situs B), lalu merender draf dengan tema
   asli. Respons pratinjau: `no-store`, `noindex`, `Referrer-Policy: no-referrer`, tidak
   masuk edge cache, dan `/preview/` dilarang di `robots.txt`. Tidak butuh secret baru.
5. **Alamat (slug)** hanya bisa diubah sebelum halaman pertama kali terbit; setelah itu
   perubahan URL lewat manajer redirect (tugas 15).
6. **Data lokal dipakai bersama** `apps/web` & `apps/admin` (`persistState` /
   `--persist-to ../../.wrangler/state`), sehingga perubahan dari admin lokal langsung terlihat
   di situs lokal dan alur pratinjau bisa dites end-to-end. Tes E2E admin menjalankan situs
   publik (port 4329) dan admin (port 4330) sekaligus.

## Konsekuensi

- Migrasi `0002_page_drafts.sql` (dua tabel baru) diterapkan otomatis ke staging saat merge.
- Penjadwalan terbit untuk halaman belum ada di editor (halaman terbit saat itu juga).
  Penjadwalan untuk artikel ada di tugas 14.
- Pratinjau memakai domain utama situs; situs tanpa domain utama belum bisa dipratinjau.
