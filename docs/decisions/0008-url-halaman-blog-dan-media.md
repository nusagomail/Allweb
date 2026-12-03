# 0008: URL halaman, blog, dan media publik

- **Status:** Diterima (2026-12-03). Menjabarkan BLUEPRINT §5–§7 untuk Fase 1 tugas 6.
- **Konteks:** BLUEPRINT belum menetapkan pola URL halaman dan blog. Media (R2) juga butuh cara disajikan sebelum media library (Fase 2) dibuat.
- **Keputusan:**
  - **Halaman:** beranda = halaman ber-slug `home` di `/`; halaman lain di `/<slug>` (satu tingkat). `/home` → 404; path dengan garis miring di akhir → 301 ke versi tanpa garis miring (diubah oleh ADR 0010), jadi setiap halaman punya satu URL. Slug sama di semua bahasa (`/tentang`, `/en/tentang`).
  - **Blog** (bila `sites.modules.blog = true`): `/blog`, `/blog/page/<n>` (n ≥ 2), `/blog/<slug>`, `/blog/category/<slug>`, `/blog/tag/<slug>` (keduanya boleh `/page/<n>`). Segmen tetap berbahasa Inggris di semua situs. Jika modul aktif, route blog menang atas halaman ber-slug `blog`. 10 artikel per halaman; halaman di luar jangkauan → 404.
  - **Visibilitas:** konten tampil bila `published`, `published_at` ≤ sekarang (artikel terjadwal otomatis muncul), dan ada terjemahan di bahasa yang diminta. Jika terjemahan tidak ada → 404, dan pemilih bahasa hanya menampilkan bahasa yang tersedia.
  - **Data sebelum render:** `apps/web/src/lib/views.ts` menyiapkan semua data (halaman/daftar/artikel, media, isi blok `post_list`) lalu status HTTP ditetapkan, baru template tema (`themes/_base/templates/`) dirender. Query ada di `@allweb/core` (halaman, media) dan `@allweb/module-blog`, selalu lewat `forSite`.
  - **Media:** disajikan Worker di `/media/<r2Key>`. Kunci R2 wajib diawali `<siteId>/`, sehingga file situs lain tidak bisa diakses dari domain lain, tanpa query database. Hanya tipe gambar yang diizinkan. Header: `immutable` (kunci unik per unggahan), `nosniff`, dan CSP `sandbox` (SVG tidak bisa menjalankan skrip). Transformasi gambar menyusul di Fase 2.
- **Konsekuensi:** Slug per bahasa dan pengalihan `/x/` → `/x` dapat ditambahkan nanti (tugas SEO/redirect) tanpa mengubah skema. Media library (Fase 2) wajib menyimpan file dengan kunci `<siteId>/...`.
