# 0020 — Dua situs demo di dua hostname staging

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §14 (Fase 1), WORKPLAN Fase 1 tugas 18, ADR 0005 (deploy), ADR 0019 (tema Samudra)

## Konteks

Fase 1 harus membuktikan bahwa satu Worker melayani **dua situs berbeda di dua hostname**,
masing-masing dengan desainnya sendiri. Akun Cloudflare belum punya domain. Pemilik memilih
opsi gratis memakai alamat `workers.dev` (2026-12-04).

## Keputusan

1. **Hostname kedua = preview otomatis branch `main`** dari Worker `allweb`:
   `main-allweb.nusagomail.workers.dev`. Hostname ini dibangun ulang setiap merge ke `main`,
   memakai resource **staging** (blok `previews` di `wrangler.jsonc`), dan tidak membutuhkan
   perubahan pengaturan Cloudflare, domain, atau biaya.
2. **Situs demo kedua "Rumah Pesisir"** (`demo-pesisir`, tema `samudra`, id/en, tanpa blog):
   - situs penginapan pesisir fiktif dengan satu beranda (hero, tentang, kamar, angka, tamu,
     FAQ, ajakan, form kontak);
   - data situs ada di `seed/staging.sql`;
   - konten ada di `seed/content-staging-pesisir.sql` (dihasilkan `seed/content.ts`). File ini
     terpisah supaya menerapkannya tidak menghapus konten "Situs Demo Staging".
3. Situs demo pertama tetap di `allweb-staging.nusagomail.workers.dev` (tema Dasar).

## Konsekuensi

- Kedua hostname memakai D1/KV/R2 staging yang sama dan dikelola dari admin staging.
- Kedua alamat tidak diindeks mesin pencari (`noindex` di semua environment selain production).
- Saat pemilik punya domain, cukup tambahkan domain itu di halaman **Domain** admin dan pasang
  Custom Domain (ADR 0018). Seed tidak perlu diubah.
