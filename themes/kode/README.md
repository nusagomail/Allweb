# themes/kode (`@allweb/theme-kode`)

Tema untuk jasa pembuatan website & aplikasi (ADR 0042).

- `theme.config.ts`: kertas biru-dingin, aksen kobalt; grotesk sistem + monospace untuk aksen.
- `layouts/KodeLayout.astro`: memakai ulang `BaseLayout` dengan kelas `t-kode`.
- `blocks/Hero.astro`: teks + jendela editor kode (hiasan) yang menulis situs sebagai komponen.
- `styles/theme.css`: CSS global, **wajib** di bawah `.t-kode`. Warna panel ajakan (`.cta`)
  dicek kontrasnya oleh `apps/web/test/themes.test.ts`.

Blok & template lain memakai `_base`.
