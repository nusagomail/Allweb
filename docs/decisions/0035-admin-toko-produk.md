# 0035 — Admin toko: kelola produk tanpa draf terpisah

**Status:** Diterima (2026-12-06, Fase 4 tugas 5, bagian produk)

## Konteks

Tugas 3–4 (keranjang, checkout, webhook) menunggu pemilik memilih payment gateway (BLUEPRINT §16
no.3). Atas persetujuan pemilik, bagian produk dari tugas 5 (admin toko) dikerjakan lebih dulu,
supaya pemilik bisa mengisi katalog sendiri. Bagian pesanan & status pembayaran menyusul setelah
tugas 3–4. Data produk mengikuti ADR 0034.

## Keputusan

- **Tanpa tabel draf.** Halaman dan artikel memakai draf terpisah (ADR 0015, 0016) karena isinya
  panjang dan ditulis bertahap. Produk berbeda: yang paling sering diubah adalah harga dan stok, dan
  perubahannya harus langsung berlaku. Maka setiap simpan langsung menulis ke tabel produk.
  Produk yang belum siap cukup berstatus `draft` (tidak tampil); produk terbit bisa
  disembunyikan lagi kapan saja.
- **Logika di `packages/modules/shop/src/admin.ts`**, semua lewat `forSite`, input divalidasi
  Zod. Halaman admin `/sites/<slug>/shop` (daftar + buat) dan `/sites/<slug>/shop/<id>` (editor).
- **Form biasa, tanpa JavaScript**, kecuali editor deskripsi (island Svelte `DescriptionField`,
  memakai editor Tiptap yang sama dengan artikel, menulis JSON ke input tersembunyi). Tanpa
  JavaScript, deskripsi lama dipertahankan.
- **Angka harga/stok dari form:** angka bulat, boleh pemisah ribuan per 3 digit ("150.000",
  "1,250,000") dan awalan "Rp". "1,5" ditolak karena bisa berarti desimal. Stok kosong = tidak
  dihitung. Harga coret harus lebih tinggi dari harga jual.
- **Aturan:** produk wajib punya minimal satu bahasa dan satu pilihan; terbit butuh minimal satu
  pilihan aktif. SKU unik per situs, maksimal 50 pilihan dan 12 foto. Foto hanya gambar milik
  situs ini; foto pertama = sampul. Alamat terkunci setelah pernah terbit. Jadwal minimal satu menit
  ke depan; produk yang sudah tayang tidak bisa dijadwalkan ulang (sembunyikan dulu).
- **Cache & audit:** perubahan pada produk yang terbit/terjadwal (sebelum atau sesudah perubahan)
  menaikkan versi konten situs (`afterPublish`); terbit sekarang juga mengabari IndexNow di
  production. Semua aksi dicatat di audit log (`product.*`). Hapus produk butuh mengetik alamatnya.

## Konsekuensi

- Tidak ada pratinjau draf produk; produk draf dilihat setelah diterbitkan (atau dijadwalkan).
  Bisa ditambah nanti bila perlu.
- Perubahan harga produk terbit langsung terlihat pengunjung; checkout nanti (tugas 3) wajib
  mengunci harga & stok saat pesanan dibuat, bukan membaca ulang setelahnya.
