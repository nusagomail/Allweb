# themes/\_base (`@allweb/theme-base`)

Tema acuan dan **fallback** untuk semua tema lain (BLUEPRINT §4).

## Kontrak tema

Setiap tema berisi:

- `theme.config.ts`: `export default defineTheme({...})` dari `@allweb/core`, berisi token warna
  **light & dark**, font, radius, lebar konten, dan metadata (slug, nama, deskripsi).
- `layouts/`: kerangka halaman (`BaseLayout.astro` menerima `title` dan `theme`).
- `blocks/`: komponen tampilan per tipe blok (`index.ts` mengekspor peta `tipe → komponen`). Tema lain cukup
  menyediakan blok yang ingin diganti; sisanya otomatis memakai `_base`. Setiap komponen menerima
  `{ block, ctx, first }` (`first` = blok pertama → judul hero jadi `<h1>`).
- `components/BlockList.astro`: merender daftar blok + JSON-LD FAQPage.

Token jadi CSS custom properties: `--color-bg`, `--color-surface`, `--color-text`, `--color-muted`,
`--color-primary`, `--color-on-primary`, `--color-border`, `--color-focus`, `--font-body`,
`--font-heading`, `--font-mono`, `--radius`, `--content-width`. Pakai hanya variabel ini di CSS tema.

## Dark mode tanpa flash (ADR 0002)

1. Default mengikuti `prefers-color-scheme` (murni CSS).
2. Pilihan manual disimpan di cookie `theme` (`light`/`dark`); skrip inline kecil di `<head>`
   memasang `<html data-theme>` sebelum halaman digambar. HTML server tetap sama untuk semua
   pengunjung, jadi aman di-cache.
3. Skrip itu punya hash tetap (`COLOR_MODE_INIT_SCRIPT_HASH`) untuk CSP (ADR 0003).

## Menambah tema baru

1. Salin folder ini ke `themes/<slug>/`, ganti `name` paket dan `slug` di `theme.config.ts`.
2. Daftarkan di `apps/web/src/themes/registry.ts`.
3. Tambahkan juga ke `THEME_CATALOG` (`packages/core/src/site-settings.ts`) dengan nama & deskripsi yang sama.
4. CSS global tema: scope di bawah kelas pada `<html>` (lihat `themes/samudra`, ADR 0019).
5. Tes kontras (`apps/web/test/themes.test.ts`) otomatis memeriksa tema baru (WCAG AA).
