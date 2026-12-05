# @allweb/module-tools

Alat interaktif (BLUEPRINT §"Alat interaktif", ADR 0026). Dinyalakan per situs lewat modul
`tools` (Pengaturan → Modul) dan dipasang ke halaman dengan blok **Alat interaktif** (`tool`).

- `src/registry.ts`: daftar alat + `toolDataSchema` (union per `tool`, dipakai `@allweb/blocks`).
- `src/loan.ts`: schema konfigurasi kalkulator cicilan + aturan antar-isian (Zod, server/admin).
- `src/loan-math.ts`: hitungan murni **tanpa dependensi**, satu-satunya yang diimpor island
  (Zod jangan sampai terkirim ke browser; dicek budget ukuran aset, ADR 0027).
- `src/LoanCalculator.svelte`: island (`client:visible`), hitungan di browser.

## Menambah alat

1. Schema konfigurasi (Zod) + logika murni tanpa dependensi (file terpisah) + tes di `src/` (tanpa akses jaringan; logika rahasia
   atau berbasis data → endpoint Worker tervalidasi).
2. Tambah ke `TOOLS` dan ke union di `toolDataSchema`.
3. Form admin: varian baru di `BLOCK_FORMS.tool` (`packages/blocks/src/fields.ts`).
4. Komponen Svelte di sini, dipetakan di `themes/_base/blocks/Tool.astro`.
5. Teks untuk pengunjung di kamus `packages/core/src/i18n/dictionary.ts` (`tool.*`).
