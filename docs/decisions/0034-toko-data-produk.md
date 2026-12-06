# 0034 — Toko: data produk, varian, stok

**Status:** Diterima (2026-12-06, Fase 4 tugas 2)

## Konteks

WORKPLAN Fase 4 tugas 2: modul toko bagian data, yaitu produk, varian, stok, terjemahan, dan schema
`Product`. Keranjang, checkout, dan payment gateway adalah tugas 3. Pilihan gateway masih keputusan
terbuka (BLUEPRINT §16 no.3), jadi tugas ini sengaja tidak menyentuh pembayaran. Data harus siap dipakai
checkout nanti tanpa migrasi besar.

## Keputusan

- **Empat tabel ber-`site_id`** (migrasi `0006_shop_products`), FK komposit `(id, site_id)` seperti
  konten lain:
  - `products`: slug unik per situs, status `draft|published`, `published_at` (bisa terjadwal), `position`.
  - `product_translations`: nama, ringkasan, deskripsi (rich text yang sama dengan halaman), SEO, per locale.
  - `product_variants`: **setiap produk punya ≥ 1 varian**; harga & stok ada di varian. Produk tanpa pilihan
    cukup satu varian tanpa nama.
  - `product_media`: foto berurutan dari pustaka media; foto pertama = sampul.
- **Uang = bilangan bulat dalam satuan terkecil** (IDR = rupiah). Tanpa float. `compare_at_price`
  (harga coret) harus lebih besar dari harga. Mata uang di `sites.settings.shop.currency`, untuk sekarang
  hanya `IDR`. Pengaturan rusak jatuh ke IDR.
- **Stok:** `stock` NULL = tidak dilacak (selalu tersedia), angka ≥ 0 = dilacak. Varian `active=false`
  disembunyikan. "Sisa N" tampil bila stok ≤ 5. Pengurangan stok yang aman (atomik) dibuat bersama checkout.
- **SKU** opsional, unik per situs (indeks unik parsial).
- **Foto produk memakai media situs yang sama**; media yang dipakai produk tidak bisa dihapus (FK RESTRICT,
  dan `mediaUsage` menampilkan "Foto produk (n)").
- **Tampil publik** bila: modul `shop` menyala, status terbit, waktunya sudah lewat, punya terjemahan di
  bahasa itu, dan punya varian aktif. Selain itu 404.
- **URL:** `/shop`, `/shop/page/<n>` (n ≥ 2), `/shop/<slug>`, dengan prefiks `/en` untuk bahasa Inggris.
  Logika di `packages/modules/shop`, tampilan di `themes/_base/templates` (tema lain memakai fallback).
  Zero-JS.
- **SEO/GEO:** JSON-LD `Product` (brand = nama situs, gambar). Satu varian → `Offer` (dengan `sku`),
  banyak varian → `AggregateOffer` (`lowPrice`/`highPrice`/`offerCount`). Ketersediaan `InStock`/`OutOfStock`.
  Breadcrumb Beranda › Toko › produk. Katalog & produk masuk sitemap (hreflang) dan `llms.txt`. Produk
  terjadwal ikut membatasi umur edge cache, seperti artikel terjadwal.

## Konsekuensi

- Checkout (tugas 3) tinggal membaca varian dan mengunci harga & stok di tabel pesanan sendiri.
- Belum ada admin produk (tugas 5); data demo diisi lewat seed.
- Mata uang selain IDR perlu menambah daftar `CURRENCIES` dan aturan digit desimal.
- Rollback: migrasi hanya membuat tabel baru, jadi bisa dibalik dengan `DROP TABLE` keempat tabel,
  atau D1 Time Travel.
