# 0042 — Tema industri & situs bisnis "Multi…"

**Status:** Diterima (2026-12-06, permintaan pemilik: enam tema sesuai standar industri dan enam
situs bisnis; alamat sementara dipilih pemilik)

## Konteks

Pemilik meminta tema untuk enam industri (Web Development, Otomotif, Teknik, Digital Agency,
Consultants, Pertanian) dan enam situs: Multiweb, Multicover, Multitangki, Multidigital,
Multifarm, Multipermit. Domain asli belum ada; pemilik memilih alamat sementara gratis.

## Keputusan

1. **Satu tema per industri**, masing-masing paket `themes/<slug>` (kontrak skill create-theme):
   `kode` (web development), `torsi` (otomotif), `baja` (teknik), lalu menyusul tema agensi digital, konsultan,
   dan pertanian, satu PR per tema + situsnya.
2. **Memakai ulang `BaseLayout`**: prop baru `htmlClass` memberi kelas tema di `<html>`. Layout
   tema cukup membungkus `BaseLayout` + mengimpor CSS tema, sehingga perilaku SEO, mode warna,
   bahasa, menu, dan chat sama persis dengan tema dasar. Ciri khas tema ada di blok Hero sendiri
   dan CSS global ter-scope (`.t-<slug>`); tanpa gambar wajib, tanpa font unduhan, tanpa JS.
3. **Tes kontras umum**: setiap selector di `styles/theme.css` yang menimpa token warna wajib
   mengisi semua token dan lolos WCAG AA (menggantikan tes khusus pita Samudra).
4. **Data situs** dari generator `packages/db/seed/industry.ts` → `industry-local.sql`
   (`<alias>.localhost`, E2E) dan `industry-staging.sql` (alamat sementara). Isi tidak memuat
   klaim yang belum diverifikasi (jumlah klien, testimoni, alamat, telepon); pemilik
   melengkapinya di admin.
5. **Alamat sementara = Preview bernama** Worker `allweb`:
   `<alias>-allweb.nusagomail.workers.dev`. Deploy command Preview branch `main` di Workers
   Builds menjalankan `scripts/preview-aliases.mjs`, yang memperbarui satu Preview per alias
   setiap merge ke `main` (kode terbaru, resource staging). Gratis, tanpa domain, tanpa Worker
   baru. Daftar alias dicek sama dengan data situs oleh tes seed.

## Konsekuensi

- Setiap merge ke `main` membangun satu Preview tambahan per situs (waktu build bertambah
  ±beberapa detik per alias, masih di kuota gratis Workers Builds).
- Alamat sementara bersifat staging: `noindex`, Turnstile kunci uji, email belum terkirim.
- Pindah ke domain asli: tambahkan domain di halaman **Domain** situs, jadikan utama, lalu
  Custom Domain di Cloudflare (langkah pemilik, skill add-site).
