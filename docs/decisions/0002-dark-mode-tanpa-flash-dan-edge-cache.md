# 0002: Dark mode tanpa flash yang kompatibel dengan edge cache

- **Status:** Diterima (pemilik, 2026-12-03). Menyimpang dari BLUEPRINT §8 ("pilihan diterapkan di server dari cookie").
- **Konteks:** HTML di-cache di edge dengan key `hostname + path + locale + content_version` (§5). Kalau server merender mode warna dari cookie, halaman cache bisa terkirim dengan mode milik pengunjung lain. Menambahkan cookie ke cache key akan menggandakan isi cache dan tetap tidak menangani kunjungan pertama.
- **Keputusan:** Server selalu merender HTML yang sama untuk semua pengunjung. Default mengikuti `prefers-color-scheme` lewat CSS (token per tema). Skrip inline yang sangat kecil di `<head>` membaca cookie pilihan manual dan memasang `data-theme` pada `<html>` **sebelum paint**, jadi tidak ada flash.
- **Konsekuensi:** Ada satu skrip inline kecil yang diizinkan CSP lewat hash (lihat ADR 0003). Tanpa JS, situs tetap mengikuti preferensi sistem.
