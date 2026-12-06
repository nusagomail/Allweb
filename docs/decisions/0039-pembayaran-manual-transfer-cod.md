# 0039 — Pembayaran manual: transfer bank & bayar di tempat (COD), konfirmasi WhatsApp

**Status:** Diterima (2026-12-06, keputusan pemilik)

## Konteks

Pemilik memutuskan **belum memakai payment gateway** (BLUEPRINT §16 no.3 ditunda). Pembayaran
cukup lewat **COD atau transfer bank**, dengan konfirmasi dari pembeli lewat **WhatsApp**.
Alur keranjang, checkout, dan pesanan dari ADR 0036 tetap dipakai.

## Keputusan

- **Pengaturan per situs** di `sites.settings.shop.payment` (diubah di admin: Toko → Pembayaran):
  nomor WhatsApp konfirmasi, transfer bank (nyala/mati, maks. 3 rekening, batas waktu transfer
  1–168 jam, bawaan 24), dan COD (nyala/mati). Divalidasi Zod. Transfer butuh minimal satu
  rekening; transfer/COD butuh nomor WhatsApp. Isian rusak = semua metode manual mati.
- **Checkout memakai metode yang aktif.** Pembeli memilih metode (radio, tanpa JavaScript). Tanpa
  metode apa pun, toko tetap katalog saja. Gateway simulasi (ADR 0036) tetap muncul sebagai
  metode tambahan hanya di lokal/preview/staging.
- **Tanpa migrasi database:** `orders.payment_provider` berisi `bank_transfer`/`cod`/`fake`.
  Satu baris `payments` per pesanan manual dengan referensi = nomor pesanan (unik per situs),
  tanpa URL bayar.
- **Halaman status pesanan** (bertoken, `private, no-store`) menampilkan petunjuk: rekening tujuan
  - batas transfer, atau catatan bayar tunai (COD), plus tombol **"Konfirmasi lewat WhatsApp"**
    (`wa.me` dengan pesan berisi nomor pesanan, total, dan nama pembeli). Rekening dibaca dari
    pengaturan saat halaman dibuka.
- **Lunas ditandai admin** (detail pesanan → "Tandai pesanan ini lunas…", dengan konfirmasi)
  memakai `markPaymentPaid` yang sudah idempotent dan memeriksa jumlah. Hanya untuk metode
  manual; tercatat di log aktivitas (`order.mark_paid`). Admin diingatkan mengecek mutasi
  rekening, bukan hanya bukti transfer.
- **Batas waktu:** transfer mengikuti pengaturan (lewat batas → kedaluwarsa, stok kembali, lewat
  job ADR 0038). COD dibayar saat barang tiba, jadi batasnya 30 hari (pengaman agar stok pesanan
  yang terlupakan kembali); admin menandai lunas atau membatalkan sebelum itu.

## Konsekuensi

- Toko bisa menerima pesanan sungguhan di production tanpa akun gateway dan tanpa biaya, setelah
  pemilik mengisi rekening dan menyalakan metode di admin (production tetap lewat persetujuan
  rilis).
- Pemilik mencocokkan transfer secara manual. Pesanan transfer yang sudah kedaluwarsa tidak bisa
  ditandai lunas (stoknya sudah dilepas); pembeli diminta memesan ulang.
- Belum ada status pengiriman (diproses/dikirim/selesai), ongkir, dan email pemberitahuan
  pesanan baru: tugas berikutnya.
- Gateway sungguhan tetap bisa ditambahkan kelak lewat antarmuka `PaymentGateway` (ADR 0036).
