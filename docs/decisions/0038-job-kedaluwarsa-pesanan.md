# 0038 — Job terjadwal: tutup pesanan yang lewat batas bayar

**Status:** Diterima (2026-12-06, Fase 4 tugas 4, bagian yang tidak bergantung gateway)

## Konteks

Pesanan memegang stok selama menunggu pembayaran (batas 2 jam, ADR 0036). Sampai sekarang
pesanan kedaluwarsa hanya ditutup saat ada yang membuka halaman pesanan, checkout berikutnya,
atau daftar pesanan admin. Kalau tidak ada kunjungan, stok produk dengan stok terbatas bisa tertahan
lama dan pembeli lain melihatnya "habis".

## Keputusan

- **Cron Trigger di `apps/jobs`**, tiap 15 menit (staging; production menyusul bersama
  rilis toko yang disetujui pemilik). Tanpa biaya tambahan.
- Langkah: `listSitesWithOverdueOrders` (query lintas situs di `packages/db/src/platform.ts`,
  hanya membaca id situs) → per situs `expireOverdueOrders(forSite(...))` (maks. 200 per situs per
  jalan). Satu situs gagal tidak menghentikan situs lain; dicoba lagi 15 menit kemudian.
- Idempotent: penutupan hanya dari status `pending_payment`, jadi aman berjalan bersamaan dengan
  penutupan dari halaman publik/admin (stok tidak kembali dua kali).
- Penutupan saat halaman dibuka tetap ada, supaya status selalu benar walau job terlambat.

## Konsekuensi

- Stok yang tertahan pesanan tak dibayar kembali paling lambat ±15 menit setelah batas bayar.
- Bagian lain tugas 4 (webhook bertanda tangan dari gateway, email konfirmasi via Queue) menunggu
  gateway sungguhan (BLUEPRINT §16 no.3) dan Email Service domain.
