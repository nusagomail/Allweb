# Review Fase 4: Interaksi & Jualan (2026-12-06)

Pemilik memutuskan (2026-12-06) **belum memakai payment gateway**: pembayaran lewat transfer bank
dan COD dengan konfirmasi WhatsApp (ADR 0039). Karena itu kriteria yang khusus gateway (sandbox,
webhook) ditunda sampai gateway dipilih (BLUEPRINT §16 no.3); kerangkanya sudah siap.

## Kriteria BLUEPRINT §14

| Kriteria                                                  | Status | Bukti                                                                                                                                                                                                   |
| --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live chat + inbox                                         | ✅     | Durable Object per percakapan, inbox per situs & gabungan, notifikasi, handoff dari chatbot (ADR 0033)                                                                                                  |
| Modul toko + pembayaran + email pesanan                   | ✅     | Produk/varian/stok/terjemahan (ADR 0034–0035), keranjang & checkout (ADR 0036), transfer bank & COD + WhatsApp (ADR 0039), email pesanan baru (ADR 0040), admin pesanan & tandai lunas (ADR 0037, 0039) |
| **Selesai jika:** alur beli end-to-end di mode sandbox    | 🟡     | Alur beli lengkap diuji E2E 3 viewport dengan gateway **simulasi** dan metode manual (`apps/web/e2e/checkout.spec.ts`, `apps/admin/e2e/orders.spec.ts`). Sandbox gateway sungguhan: menunggu §16 no.3   |
| **Selesai jika:** webhook terverifikasi & idempotent      | ⏸      | Ditunda bersama gateway. `markPaymentPaid` sudah idempotent dan mengecek jumlah (tes unit `orders.test.ts`); antarmuka `PaymentGateway` siap untuk verifikasi tanda tangan                              |
| **Selesai jika:** chat realtime berfungsi antar perangkat | ✅     | E2E dua browser (pengunjung ↔ admin) × 3 viewport; staging aktif sejak 2026-12-05                                                                                                                       |

## Review keamanan (manual, area pembayaran & pesanan)

| Area                      | Hasil | Catatan                                                                                                                                                                                      |
| ------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Harga & stok              | ✅    | Harga selalu dibaca ulang dari D1 saat checkout; `expectedTotal` berbeda → pembeli diminta cek ulang; stok dipotong atomik (tes rebutan stok terakhir)                                       |
| Isolasi antar-situs       | ✅    | Semua query lewat `forSite()`; pesanan, pembayaran, dan nomor rekening per situs                                                                                                             |
| Halaman status pesanan    | ✅    | Butuh id + token acak 256-bit; hanya hash SHA-256 yang disimpan, dibandingkan waktu-konstan; `private, no-store`, noindex; Referer lintas situs hanya origin (token tidak bocor ke WhatsApp) |
| CSRF & input              | ✅    | `security.checkOrigin` Astro; body dibatasi (keranjang 4 KB, checkout 8 KB); metode bayar harus salah satu yang aktif; data pembeli divalidasi Zod                                           |
| Penyalahgunaan            | 🟡    | Rate limit checkout per situs + IP. Pesanan COD menahan stok hingga 30 hari: pesanan palsu bisa menahan stok; pemilik dapat membatalkannya di admin (stok kembali). Pantau setelah tayang    |
| Tandai lunas (admin)      | ✅    | Di balik Cloudflare Access + cek Origin; hanya pesanan manual yang masih menunggu, jumlah harus sama; tercatat di audit log                                                                  |
| Email pesanan             | ✅    | Teks pembeli di-escape di HTML, subjek satu baris (anti header injection), Reply-To pembeli; gagal kirim tidak membatalkan pesanan                                                           |
| Gateway simulasi          | ✅    | Hanya aktif bila `PAYMENT_GATEWAY=fake` **dan** bukan production; halaman dengan CSP `default-src 'none'`; URL kembali dibatasi origin sendiri                                               |
| Rahasia                   | ✅    | Tidak ada kunci pembayaran di repo (belum ada gateway); nomor rekening & WhatsApp adalah data publik yang memang ditampilkan ke pembeli                                                      |
| Dependency (`pnpm audit`) | 🟡    | Kode produksi (`--prod`): 0 temuan. 1 temuan sedang di alat Lighthouse CI (`glob` lama), hanya alat pengembangan, sama seperti fase sebelumnya                                               |

## Yang ditunda / menunggu pemilik

- Payment gateway sungguhan (sandbox → webhook bertanda tangan → email konfirmasi ke pembeli).
- Ongkir RajaOngkir: menunggu akun & API key dari pemilik (lewat formulir aman, bukan chat).
- Email pesanan baru aktif setelah domain email disiapkan (langkah di `docs/deploy.md`).
- Live chat & toko di production tetap mati sampai rilis disetujui.

## Cek staging oleh pemilik

1. Buka admin staging → **Situs Demo Staging** → **Toko → Pembayaran**: isi rekening contoh, nomor WhatsApp, nyalakan transfer bank & COD, simpan.
2. Buka situs staging → **Toko** → pilih produk → **Tambah ke keranjang** → **Buat pesanan** dengan metode transfer bank.
3. Di halaman pesanan, pastikan rekening & tombol **Konfirmasi lewat WhatsApp** tampil.
4. Kembali ke admin → **Toko → Pesanan** → buka pesanan tadi → **Tandai lunas**.
