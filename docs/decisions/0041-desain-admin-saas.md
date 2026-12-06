# 0041 — Desain ulang dashboard admin bergaya SaaS

**Status:** Diterima (2026-12-06, permintaan pemilik: "desain dashboard admin sesuai standar SaaS,
responsif semua halaman")

## Konteks

Admin awalnya memakai tata letak sederhana (menu atas, kartu terpisah). Seiring bertambahnya
modul (toko, pesan, live chat, AI) menu menjadi padat dan kurang nyaman di HP.

## Keputusan

- **Tata letak aplikasi:** menu samping (sidebar) berkelompok — Ringkasan; Konten; Jualan &
  pesan; Situs — plus bagian "Semua situs" (inbox & chat gabungan, aktivitas). Bilah atas berisi
  pemilih situs, tautan "Buka situs", dan pilihan tampilan Sistem/Terang/Gelap.
- **HP & tablet (< 64rem):** sidebar menjadi laci yang dibuka tombol menu memakai
  **Popover API** (`popover` + `popovertarget`) — tanpa JavaScript, bisa ditutup dengan Esc atau
  klik di luar. Desktop: sidebar tetap tampil (sticky).
- **Token desain** di `apps/admin/src/styles/admin.css` (palet "pesisir": kanvas abu kehijauan,
  aksen teal; mode terang & gelap). Gaya per halaman hanya memakai token ini.
- **Ikon** SVG garis buatan sendiri (`lib/icons.ts`, `Icon.astro`), tanpa library ikon.
  **Penanda situs** berupa kotak inisial berwarna tetap per slug (`SiteMark.astro`).
- Daftar berisi kartu (pesan, pesanan, halaman, artikel, …) otomatis tampil sebagai satu panel
  berbaris (aturan global di `admin.css`), seperti tabel di aplikasi SaaS.
- Beranda admin: kartu per situs (status, bahasa, tema, pesan & chat baru). Ringkasan situs:
  checklist persiapan, angka penting (pesan baru, chat belum dibaca, pesanan menunggu bayar,
  halaman tayang), aktivitas terbaru, dan info situs.
- Tetap mengikuti CSP admin (tanpa `style=` inline) dan zero-JS (ADR 0001, 0003).

## Konsekuensi

- Tes E2E memakai helper `e2e/menu.ts` (`openMenu`) untuk membuka laci di HP/tablet sebelum
  mengklik menu samping.
- Halaman baru cukup memakai token & kelas dasar (`.card`, `.badge`, `button.primary`) agar
  tampil konsisten.
