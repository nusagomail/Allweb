# 0023. Media library: unggah ke R2, versi WebP dibuat di browser admin

- Status: diterima (2026-12-04, keputusan pemilik: "Diolah di browser admin")
- Terkait: ADR 0008 (media dari R2), 0012 (CSP), 0014 (admin), 0015 (editor blok)

## Konteks

WORKPLAN Fase 2 tugas 1 meminta media library: unggah langsung ke R2, folder, pencarian,
alt per bahasa, titik fokus, dan transformasi gambar. Transformasi bisa dilakukan oleh
Cloudflare Images (5.000 transformasi gratis per bulan, lalu berbayar) atau dibuat sekali
saat unggah. Pemilik memilih opsi tanpa biaya tambahan.

## Keputusan

1. **Versi ukuran dibuat di browser admin** (island Svelte `MediaUploader`):
   `createImageBitmap` + canvas → WebP kualitas 0,82 untuk lebar 480, 960, 1600 px yang lebih
   kecil dari aslinya. File asli tetap disimpan. Browser yang tidak bisa membuat WebP tetap
   bisa mengunggah (tanpa versi kecil). SVG tidak diolah.
2. **Server tidak percaya browser**: jenis & ukuran file dibaca dari byte awal
   (`sniffImage`, tanpa library). Versi wajib WebP, lebar unik, tidak lebih lebar dari asli,
   rasio sama (±2 %), maksimal 3; asli ≤ 15 MB, versi ≤ 5 MB. HTML/skrip yang mengaku PNG
   ditolak (422). Bila sebagian gagal, file R2 yang sudah tertulis dihapus lagi.
3. **Kunci R2** `<siteId>/m/<mediaId>/original.<ext>` dan `<siteId>/m/<mediaId>/<lebar>.webp`
   (tetap diawali `siteId`, sehingga route `/media/` lama tetap menjaga kepemilikan).
4. **Skema** (migrasi 0004, hanya `ADD COLUMN`): `name`, `focal_x`, `focal_y` (0–100, bawaan
   50), `variants` (JSON), indeks `(site_id, created_at)`. Folder = teks `a/b/c` (huruf kecil,
   angka, `-`, maks 3 tingkat), bukan tabel terpisah.
5. **Situs publik**: `<img srcset sizes>` dari versi + file asli sebagai ukuran terbesar.
   Titik fokus lewat kelas `fx-NN fy-NN` (dibulatkan ke kelipatan 10) di
   `themes/_base/styles/focal.css`, bukan atribut `style` (CSP berbasis hash).
   Gambar Open Graph tetap memakai file asli (PNG/JPEG).
6. **Hapus aman**: ditolak bila media masih dipakai (gambar OG/logo pengaturan, blok halaman
   terbit & draf, sampul artikel, foto penulis); daftar pemakaian ditampilkan.
7. Admin: grid + cari (nama & alt) + saring folder tanpa JavaScript (form GET), halaman detail
   (nama, folder, alt per bahasa, titik fokus, info, pemakaian, hapus). Perubahan menaikkan
   `content_version` agar cache situs diperbarui. Semua tercatat di audit log.

## Konsekuensi

- Tanpa biaya transformasi; gambar besar tetap hemat kuota di HP.
- Gambar yang diunggah sebelum fitur ini tidak punya versi kecil (dipakai file asli).
- Bila kelak butuh ukuran/format lain (mis. AVIF), perlu unggah ulang atau proses latar.
