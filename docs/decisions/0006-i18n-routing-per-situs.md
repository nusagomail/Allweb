# 0006: Routing bahasa per situs, bukan fitur i18n bawaan Astro

- **Status:** Diterima (2026-12-03). Menjabarkan BLUEPRINT §5 langkah 3 dan §8.
- **Konteks:** Fitur i18n bawaan Astro dikonfigurasi statis per proyek (satu `defaultLocale` untuk semua). Kita punya banyak situs dalam satu Worker, dan setiap situs punya bahasa default serta daftar bahasa aktifnya sendiri di database.
- **Keputusan:**
  - Locale ditentukan di middleware oleh `decideLocale()` (`@allweb/core`), berdasarkan `site.defaultLocale` dan `site.enabledLocales`.
  - Bahasa default ada di `/` tanpa prefix. Bahasa lain memakai prefix `/<kode>/`.
  - Prefix bahasa default dialihkan 301 ke URL tanpa prefix, sehingga setiap konten punya satu URL kanonik. `/en` dialihkan ke `/en/`.
  - Prefix bahasa yang tidak aktif di situs itu diperlakukan sebagai path biasa (berujung 404).
  - Satu route catch-all `src/pages/[...slug].astro` membaca `Astro.locals.locale` dan `Astro.locals.path`.
  - String UI disimpan di kamus TypeScript (`packages/core/src/i18n/dictionary.ts`). Kamus `en` wajib punya kunci yang sama dengan `id` (dicek compiler). Konten situs tetap disimpan di tabel `*_translations`.
- **Konsekuensi:** Helper Astro i18n (`getRelativeLocaleUrl`, dll.) tidak dipakai; gantinya `localizePath()` dan `localeAlternates()`, yang juga dipakai untuk hreflang (tugas SEO). Menambah bahasa baru berarti mengubah `LOCALES` + CHECK constraint di database + kamus.
