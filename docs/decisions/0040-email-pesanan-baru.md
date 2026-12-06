# 0040 — Email pemberitahuan pesanan baru

**Status:** Diterima (2026-12-06, permintaan pemilik: "order pesanan masuk ke dashboard & email")

## Konteks

Pesanan sudah masuk ke Admin → Toko → Pesanan (ADR 0037). Pemilik juga ingin diberi tahu lewat
email setiap ada pesanan baru, terutama karena pembayaran kini manual (ADR 0039).

## Keputusan

- Saat pesanan berhasil dibuat (semua metode), Worker publik mengirim email ke alamat
  pemberitahuan situs (`settings.contact.notifyEmail`, diatur di Pengaturan → Formulir kontak),
  memakai mekanisme yang sama dengan form kontak dan live chat (ADR 0009, 0033): binding
  `send_email` + `CONTACT_FROM`.
- Isi: nomor pesanan, total, metode bayar, data pembeli, alamat, catatan, dan daftar barang.
  Teks pembeli di-escape di HTML dan dibuat satu baris di subjek/nama (anti header injection).
  `Reply-To` = email pembeli, jadi pemilik bisa langsung membalas.
- Dikirim di latar (`waitUntil`). Gagal kirim hanya dicatat di log; pesanan tidak dibatalkan.
- Belum ada email ke pembeli: Email Routing hanya bisa mengirim ke alamat tujuan yang sudah
  diverifikasi. Konfirmasi ke pembeli tetap lewat halaman status pesanan dan WhatsApp.

## Konsekuensi

- Email baru benar-benar terkirim setelah pemilik menyiapkan domain di Cloudflare Email Service
  dan alamat penerima terverifikasi (langkah yang sama dengan email form kontak). Sebelum itu,
  pesanan tetap tampil di admin.
- Email ke pembeli butuh Email Sending ke alamat bebas (mungkin berbayar): keputusan terpisah.
