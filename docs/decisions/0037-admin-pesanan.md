# 0037 — Admin toko: daftar & detail pesanan

**Status:** Diterima (2026-12-06, Fase 4 tugas 5, bagian pesanan)

## Konteks

Sejak ADR 0036 pembeli bisa membuat pesanan (pembayaran masih simulasi). Pemilik perlu melihat
pesanan yang masuk, data pembeli, dan statusnya, serta membatalkan pesanan yang tidak jadi.

## Keputusan

- **Halaman** `/sites/<slug>/shop/orders` (daftar) dan `/sites/<slug>/shop/orders/<id>`
  (detail), hanya bila modul toko aktif. Tautan "Pesanan (N menunggu bayar)" di halaman Toko.
  Tanpa JavaScript.
- **Daftar:** terbaru dulu, 30 per halaman, tab Semua / Menunggu bayar / Lunas /
  Batal-kedaluwarsa (dengan jumlah), cari nomor pesanan, nama, atau email (karakter wildcard
  `LIKE` dibuang). Logika di `packages/modules/shop/src/admin-orders.ts`, semua lewat `forSite`.
- **Kedaluwarsa ditutup saat dilihat:** membuka daftar/detail menutup dulu pesanan yang lewat
  batas bayar (stok kembali), sama seperti di situs publik. Belum ada job terjadwal (tugas 4).
- **Detail:** barang dengan harga saat dipesan, pembeli (tautan email, telepon, WhatsApp
  `wa.me` dari nomor 08… → 628…), pembayaran (gateway, status, referensi), dan waktu
  (dibuat, batas bayar, dibayar, ditutup).
- **Satu aksi: batalkan** pesanan yang masih menunggu pembayaran (konfirmasi dua langkah, stok
  kembali, tercatat di aktivitas `order.cancel`). Pesanan lunas tidak bisa dibatalkan dari sini:
  pengembalian dana mengikuti gateway sungguhan nanti.

## Konsekuensi

- Pemilik bisa memantau dan menindaklanjuti pesanan uji coba di staging sekarang.
- Belum ada: status pengiriman (dikemas/dikirim/selesai), tandai lunas manual (transfer bank),
  ekspor CSV, notifikasi email pesanan baru. Diputuskan bersama gateway sungguhan.
