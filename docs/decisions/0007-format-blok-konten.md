# 0007: Format blok konten, validasi, dan rendering aman

- **Status:** Diterima (2026-12-03). Menjabarkan BLUEPRINT §4 dan §7.
- **Konteks:** Halaman disimpan sebagai daftar blok JSON (`page_translations.blocks`). Data itu ditulis dari admin, tetapi tetap diperlakukan sebagai input yang tidak dipercaya saat dirender di Worker publik.
- **Keputusan:**
  - Setiap blok berbentuk amplop `{ id, type, v, data }`. `id` stabil (dipakai sebagai anchor `#id` dan kunci data), `v` adalah versi skema. Perubahan `data` yang tidak kompatibel berarti menaikkan `v` dan menambah migrasi data.
  - Schema Zod per tipe ada di `packages/blocks` (`z.strictObject`: field tak dikenal ditolak). Teks dalam blok berupa teks biasa per bahasa, karena satu daftar blok disimpan per locale.
  - `parseBlocks()` melewati blok yang rusak, tipenya tak dikenal, versinya tidak didukung, atau ID-nya ganda (dicatat di `issues`), sehingga satu blok bermasalah tidak menjatuhkan seluruh halaman. Admin memakai `parseBlock()` yang melempar error dan menolak simpan.
  - **Rich text** memakai JSON format Tiptap dengan daftar node/mark yang diizinkan (heading h2–h4). HTML dibuat sendiri oleh `richTextToHtml()` dengan escape penuh. Tidak ada HTML mentah dari konten.
  - **Tautan** hanya boleh berupa path situs, `#anchor`, http(s), `mailto:`, atau `tel:`. `javascript:`, `data:`, dan `//host` ditolak.
  - **Embed** hanya untuk penyedia yang diizinkan (YouTube via `youtube-nocookie`, Vimeo `dnt=1`, Google Maps). Yang disimpan hanya ID atau kueri; URL iframe dibangun di kode. Daftar origin (`EMBED_ORIGINS`) dipakai CSP `frame-src` di tugas keamanan.
  - **Gambar** dirujuk lewat `mediaId`. Halaman menyiapkan `BlockContext` (media, hasil kueri `post_list`) sekali sebelum render, sehingga tidak ada kueri per blok. Media yang sudah dihapus tidak dirender, dan blok tetap tampil.
  - **FAQ**: satu JSON-LD `FAQPage` per halaman, gabungan semua blok `faq`, diserialisasi aman untuk `<script>`.
  - Komponen render ada di `themes/<tema>/blocks/`. Tema hanya perlu menyediakan blok yang ingin diganti; sisanya otomatis memakai `_base` (registry di `apps/web`).
- **Konsekuensi:** Menambah tipe blok = schema + versi di `packages/blocks`, komponen di `_base`, tes (kelak skill `create-block`). Tiptap di admin (tugas 14) wajib dibatasi ke node/mark yang sama.
