# 0016 — Editor blog: Tiptap, kategori/tag, jadwal terbit

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §3, §6, §7 & §12, WORKPLAN Fase 1 tugas 14, ADR 0013 (edge cache), ADR 0015 (editor halaman)

## Konteks

Admin harus bisa menulis artikel blog per bahasa dengan editor teks kaya (BLUEPRINT: Tiptap,
disimpan sebagai JSON), memilih kategori/tag, mengisi SEO per artikel, dan menjadwalkan
terbit. Alurnya harus sama amannya dengan editor halaman (draf → pratinjau → terbit).

## Keputusan

1. **Mesin editor di `@allweb/module-blog` (`src/editor.ts`)**, bukan di admin: validasi,
   draf, terbit, jadwal, kategori/tag, dan pratinjau artikel. Bagian yang sama dengan editor
   halaman (hasil validasi, helper Zod, token pratinjau, waktu WIB) dipindah ke
   `@allweb/core` (`content/editing.ts`).
2. **Tabel `post_drafts`** (per artikel + bahasa: judul, ringkasan, isi, SEO, FAQ). Situs
   publik tetap membaca `post_translations`. "Terbitkan" memvalidasi ulang, menyalin draf,
   lalu menghapusnya (idempoten), seperti halaman.
3. **Pengaturan artikel berlaku langsung** (tanpa draf): penulis, gambar sampul, kategori,
   tag, dan alamat. Semua harus milik situs itu (dicek di kode dan oleh FK komposit). Alamat
   hanya bisa diubah sebelum artikel pertama kali terbit.
4. **Jadwal = `published_at` di masa depan** (status `published`). Situs publik sudah
   menyembunyikannya dan memotong umur edge cache sampai jadwal itu (ADR 0013). Isian jadwal
   memakai WIB (UTC+7 tetap). Artikel yang sudah tayang tidak bisa dijadwalkan ulang; artikel
   terjadwal bisa diubah jadwalnya, diterbitkan sekarang, atau dibatalkan (kembali draf).
   Setiap terbit/jadwal/batal menaikkan `content_version`; IndexNow hanya untuk artikel yang
   benar-benar tayang dan hanya di production.
5. **Tiptap 3 (`@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/pm`, versi dikunci)** hanya di
   admin, dimuat sebagai island Svelte. Hanya format yang didukung renderer situs yang
   tersedia di toolbar (judul 2–4, tebal, miring, coret, tautan, daftar, kutipan, garis);
   garis bawah dimatikan. `injectCSS: false` karena CSP admin tidak mengizinkan `<style>`
   sisipan; gaya editor ada di `apps/admin/src/styles/editor.css`. Tautan dicek dengan
   `hrefSchema` yang sama dengan server. Server tetap memvalidasi ulang (`richTextSchema`):
   atribut tambahan dibuang, node/tautan tidak aman ditolak. Editor yang sama dipakai untuk
   blok `rich_text` di editor halaman (pengganti teks polos sementara dari ADR 0015).
6. **Token pratinjau dipakai bersama**: `preview_tokens` kini punya `page_id` atau `post_id`
   (tepat satu, dicek constraint). Situs publik `/preview/<token>` merender halaman atau
   artikel dengan template tema asli.
7. **Kategori & tag**: buat, ganti nama per bahasa, hapus (tautan ke artikel ikut terhapus,
   artikelnya tetap). Slug tidak bisa diubah supaya URL arsip tidak rusak.

## Konsekuensi

- Migrasi `0003_post_drafts.sql`: tabel baru + `preview_tokens` dibangun ulang (diedit manual:
  drizzle-kit menyalin kolom yang belum ada, dan `PRAGMA foreign_keys` tidak berlaku di D1).
  Token pratinjau lama ikut tersalin; umurnya hanya 15 menit.
- Bundle admin bertambah (Tiptap + ProseMirror), hanya dimuat di halaman editor. Situs publik
  tidak terpengaruh (tetap tanpa JavaScript untuk konten).
- Penulis (authors) belum bisa dikelola dari admin; dipilih dari data yang ada.
- Modul blog harus aktif untuk situs itu (`sites.modules.blog`); pengaturannya menyusul di
  tugas 15.
