# 0017 — Admin: pesan masuk, navigasi, redirect, pengaturan situs

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §5, §6, §9 & §12, WORKPLAN Fase 1 tugas 15, ADR 0006 (i18n), ADR 0009 (form
  kontak), ADR 0010 (robot AI), ADR 0013 (edge cache), ADR 0014 (fondasi admin)

## Konteks

Admin butuh menu per situs untuk Pesan masuk, Navigasi, Redirect, dan Pengaturan, plus inbox
gabungan semua situs (BLUEPRINT §12). Semuanya mengubah data yang dibaca situs publik dari
cache (edge cache HTML, cache tenant), jadi perubahan harus langsung terlihat tanpa
menampilkan campuran data lama dan baru.

## Keputusan

1. **Pesan masuk.** Query per situs di `@allweb/module-contact` (`inbox.ts`, lewat
   `forSite`); inbox gabungan dan hitungan "baru" per situs di `packages/db/src/platform.ts`
   (satu-satunya tempat query lintas tenant). Status: `new` → `read` otomatis saat dibuka;
   aksi arsipkan, kembalikan, tandai belum dibaca, hapus permanen (dengan konfirmasi
   `<details>`). Balas lewat tautan `mailto:`. Isi pesan selalu dirender sebagai teks.
   Jumlah pesan baru tampil di topbar dan menu situs.
2. **Navigasi.** Menu header & footer per bahasa di tabel `navigation` (2 tingkat,
   `navItemsSchema`). Path internal ditulis **tanpa prefix bahasa**; tema menambahkannya
   sesuai bahasa halaman (`localizeNavHref`), jadi `/tentang` di menu Inggris menjadi
   `/en/tentang`. Tema `_base` merender menu lewat prop `nav` di Layout (`SiteNav.astro`):
   sub-menu memakai `<details>` (tanpa JavaScript), halaman aktif diberi `aria-current`,
   di layar sempit sub-menu ikut alur halaman. Tautan "Blog" bawaan hanya tampil bila menu
   header kosong. Editor menu = island Svelte yang mengirim form biasa berisi JSON
   (divalidasi ulang di server); saran alamat dari daftar halaman terbit (`<datalist>`).
3. **Redirect.** `createRedirect` menormalkan alamat lama (tanpa `/` di akhir), menolak
   beranda, `?`/`#`, alamat ganda, redirect ke diri sendiri, dan putaran (A→B→A, ditelusuri
   sampai 50 langkah). Tujuan: path internal atau URL `https://`. Redirect tetap hanya dicek
   saat halaman tidak ditemukan.
4. **Pengaturan situs** (satu form per bagian, tanpa JavaScript): umum (nama, status), tampilan
   (tema dari `THEME_CATALOG`), bahasa (bahasa aktif + bahasa utama yang wajib aktif), modul
   (blog), SEO default (`sites.settings.seo`: deskripsi per bahasa, kebijakan robot AI, data
   usaha untuk JSON-LD), dan formulir kontak (`sites.settings.contact.notifyEmail`). Form →
   patch divalidasi Zod di `@allweb/core` (`parseSettingsSection`), lalu `updateSite` di
   `platform.ts` (validasi ulang, termasuk bahasa utama terhadap nilai tersimpan). Slug situs
   tidak bisa diubah. `logoMediaId` lama dipertahankan sampai ada pemilih media.
5. **Katalog tema** (`THEME_CATALOG` di core) dipakai admin tanpa memuat kode tema. Tes
   `apps/web` memastikan katalog sama dengan registry tema.
6. **Kesegaran cache.** Setiap simpan menaikkan `content_version`. Setelah pengaturan situs
   disimpan, cache tenant semua hostname situs dihapus dari KV. Karena isolate situs publik
   masih bisa memegang data situs lama di memori (±30 detik) dan KV eventually consistent,
   **`updatedAt` situs kini ikut kunci edge cache HTML** (`__s`). Halaman yang dirender
   dengan data situs lama tersimpan di kunci lama, sehingga tidak pernah tersaji setelah data
   baru terbaca. Entri KV lama tanpa `updatedAt` gagal validasi dan dibaca ulang dari D1.
7. **Audit**: `message.*`, `navigation.update`, `redirect.create|delete`, `site.update`
   (dengan nama bagian), dengan label bahasa Indonesia di halaman Aktivitas.

## Konsekuensi

- Tidak ada migrasi baru (tabel `navigation`, `redirects`, `contact_messages` sudah ada sejak
  0001). Seed demo kini berisi contoh menu header untuk Demo A.
- Perubahan pengaturan situs bisa butuh ±1 menit sampai terlihat di semua lokasi edge
  (disampaikan di admin).
- Integrasi (mis. analytics) dan pemilih logo dari pustaka media belum ada; menyusul bersama
  pustaka media.
- Mengubah bahasa utama mengubah URL halaman; admin memberi peringatan. Redirect otomatis untuk
  kasus ini belum dibuat.
