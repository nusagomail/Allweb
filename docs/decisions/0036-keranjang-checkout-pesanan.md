# 0036 — Keranjang, checkout, dan pesanan (dengan gateway simulasi)

**Status:** Diterima (2026-12-06, Fase 4 tugas 3, tanpa gateway sungguhan)

## Konteks

Pemilik menunda pilihan payment gateway (BLUEPRINT §16 no.3), lalu memilih "keranjang & pesanan
dulu": alur beli dibangun sekarang, pembayarannya memakai gateway **simulasi** khusus uji coba, dan
gateway sungguhan (Midtrans/Xendit/…) dipasang belakangan di titik yang sama. Production tetap
katalog saja sampai gateway sungguhan siap.

## Keputusan

- **Keranjang di cookie pembeli** (`allweb_cart`, HttpOnly, SameSite=Lax, 30 hari), bukan di
  database: isinya hanya `[[idVarian, jumlah]]` (maks. 20 baris, jumlah 1–99), divalidasi Zod;
  cookie rusak = keranjang kosong. Harga, nama, dan stok **selalu dibaca ulang dari database**.
  Tidak ada data keranjang di server, jadi tidak perlu pembersihan.
- **Halaman tanpa JavaScript:** form POST biasa → 303 → GET (`/api/shop/cart`,
  `/api/shop/checkout`). Cek CSRF lewat `security.checkOrigin` Astro. Halaman keranjang,
  checkout, dan status pesanan mengirim `cache-control: private, no-store` dan `noindex` (edge cache
  menolak menyimpannya, ADR 0013). Halaman produk tetap di-cache karena formnya sama untuk semua.
- **Pesanan mengunci harga:** `orders` + `order_items` (migrasi `0007_shop_orders`) menyalin
  nama, varian, SKU, dan harga saat itu. Checkout menolak bila total berbeda dari yang dilihat
  pembeli (`expectedTotal`) atau isi keranjang berubah, lalu pembeli kembali ke keranjang dengan
  pemberitahuan.
- **Stok dipotong saat pesanan dibuat**, secara atomik (`stock = stock - n WHERE stock >= n`);
  bila satu baris gagal, potongan yang sudah terjadi dikembalikan. Dua pembeli yang berebut stok
  terakhir: hanya satu yang berhasil (diuji). Batas bayar **2 jam**; pesanan yang lewat batas
  menjadi `expired` dan stoknya kembali (dicek saat checkout berikutnya dan saat halaman status
  dibuka). Batal/kedaluwarsa hanya dari `pending_payment`, jadi stok tidak kembali dua kali.
- **Halaman status pesanan** `/shop/order/<id>?t=<token>`: token acak 256 bit, hanya hash
  SHA-256 yang disimpan. Tanpa token yang cocok → 404. Waktu ditampilkan dalam WIB.
- **Pembayaran lewat antarmuka `PaymentGateway`** (`createCheckout` → URL halaman bayar +
  referensi). `markPaymentPaid` idempotent, memeriksa jumlah, dan tidak menghidupkan pesanan yang
  sudah ditutup (keputusan admin). Gateway sungguhan nanti cukup mengimplementasikan antarmuka ini
  plus webhook bertanda tangan (tugas 4).
- **Gateway simulasi** (`PAYMENT_GATEWAY=fake`): halaman `/api/shop/fake-gateway` dengan tombol
  "Bayar (simulasi)" dan "Batalkan", bertuliskan jelas "tidak ada uang sungguhan". Aktif di lokal,
  preview, dan staging. **Tidak pernah di production:** variabelnya tidak ada di konfigurasi
  production, dan kode tetap menolaknya bila `APP_ENV=production`, kecuali di `localhost`
  (build lokal/E2E memakai APP_ENV production).
- **Batas laju checkout:** binding `CHECKOUT_RATE_LIMIT`, 20 pesanan baru per menit per situs +
  IP (konfigurasi saja, tanpa biaya).
- Slug produk `page`, `cart`, `checkout`, `order` dicadangkan (ditolak di admin).

## Konsekuensi

- Alur beli lengkap bisa dicoba di staging tanpa akun gateway dan tanpa biaya.
- Bila validasi server menolak data pembeli, isian form tidak dipertahankan (pola redirect).
  Validasi browser (`required`, `type=email`, `pattern`) meniru aturan Zod sehingga kasus ini
  jarang terjadi.
- Belum ada: daftar pesanan di admin (tugas 5, bagian pesanan, PR berikutnya), email konfirmasi,
  ongkir/pajak (total = subtotal), webhook gateway sungguhan (tugas 4).
- Pesanan lama tidak dihapus otomatis; kebijakan retensi data pembeli diputuskan bersama pemilik
  sebelum production.
