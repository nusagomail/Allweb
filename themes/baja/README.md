# themes/baja (`@allweb/theme-baja`)

Tema untuk usaha teknik & fabrikasi: tangki, konstruksi baja, permesinan (ADR 0042).

- `theme.config.ts`: abu pelat baja, aksen hijau patina; grotesk industri untuk judul.
- `layouts/BajaLayout.astro`: memakai ulang `BaseLayout` dengan kelas `t-baja`.
- `blocks/Hero.astro`: gambar teknik tangki (SVG dekoratif) di kertas milimeter, dengan garis ukur
  dan kotak judul berisi nama situs.
- `styles/theme.css`: CSS global di bawah `.t-baja`. Warna pelat bordes (`.cta`) dicek
  kontrasnya oleh `apps/web/test/themes.test.ts`.

Blok & template lain memakai `_base`.
