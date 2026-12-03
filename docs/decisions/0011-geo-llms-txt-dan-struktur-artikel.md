# 0011 — GEO: llms.txt dinamis dan struktur artikel

- Status: diterima
- Tanggal: 2026-12-03
- Terkait: BLUEPRINT §9 (GEO), ADR 0010 (SEO & bot AI)

## Konteks

Mesin AI (ChatGPT, Claude, Perplexity, Google AI) makin sering menjadi pintu masuk pengunjung.
Mereka lebih mudah mengutip situs yang ringkasannya jelas, strukturnya rapi, dan sumbernya
(penulis/bisnis) jelas. BLUEPRINT §9 meminta `llms.txt` dinamis per domain, ringkasan/TL;DR,
blok FAQ, serta info penulis & bisnis (E-E-A-T).

## Keputusan

1. **`llms.txt` per domain & bahasa** (format <https://llmstxt.org>), dibuat dari database:
   - `/llms.txt` = bahasa default situs; bahasa lain di `/<kode>/llms.txt`
     (prefix bahasa default → 301, kode tak aktif → 404), konsisten dengan ADR 0006.
   - Isi: judul situs, ringkasan (`settings.seo.description[bahasa]`, cadangan: deskripsi SEO
     beranda), info bisnis dari `settings.seo.organization` (nama resmi, alamat, telepon,
     email, profil resmi), bagian **Halaman** (beranda dulu), **Artikel terbaru** (maks. 50,
     hanya bila modul blog aktif), dan **Optional** (sitemap bahasa itu + versi bahasa lain).
   - Hanya konten yang tampil publik (draf/terjadwal tidak ikut). Teks dari pengguna dijadikan
     satu baris dan di-escape agar tidak bisa menyisipkan heading/tautan palsu.
   - `text/plain`, cache 1 jam (sama dengan sitemap). Disajikan juga di staging (robots.txt
     staging tetap `Disallow: /`).
2. **Ringkasan artikel = `excerpt`** yang sudah ada, ditampilkan sebagai bagian berlabel
   "Ringkasan/Summary" di atas artikel. Tidak menambah kolom baru (tanpa migrasi).
3. **Kesegaran**: tanggal "Diperbarui" tampil bila artikel diubah ≥ 1 hari setelah terbit;
   `dateModified` di JSON-LD selalu diisi.
4. **Penulis (E-E-A-T)**: kotak penulis menampilkan tautan profil (`authors.links`, divalidasi
   ulang dengan Zod, `rel="me"`); JSON-LD `Person` berisi `description`, `image`, `url`, `sameAs`.
5. FAQ artikel sudah dirender sebagai blok FAQ + JSON-LD `FAQPage` (tugas 5–6); tetap dipakai.

## Belum dikerjakan (sengaja)

- Salinan Markdown tiap halaman (`/halaman.md`) dan `llms-full.txt`: ditunda sampai ada
  kebutuhan nyata, karena menggandakan konten dan beban cache.
- Pengaturan crawler AI di dashboard Cloudflare (AI Crawl Control) per domain: butuh domain
  production & persetujuan pemilik; dilakukan saat domain disambungkan. robots.txt (ADR 0010)
  sudah berlaku.
- Mengisi `settings.seo` per situs lewat admin: tugas 15. Untuk demo diisi di seed.
