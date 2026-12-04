# themes/samudra (`@allweb/theme-samudra`)

Tema untuk usaha pesisir, penginapan, dan wisata (ADR 0019).

- `theme.config.ts`: token halaman (kabut laut), serif untuk judul, dan sans humanis untuk isi.
  Semua font memakai font sistem.
- `layouts/SamudraLayout.astro`: header & footer berupa pita laut dalam dengan tepi ombak.
- `blocks/Hero.astro`: hero berupa pita selebar layar. Hero pertama menyatu dengan header.
- `styles/theme.css`: CSS global, **wajib** di bawah `.t-samudra`. Warna pita (`.sm-tide`)
  dicek kontrasnya oleh `apps/web/test/themes.test.ts`.

Blok & template lain memakai `_base`.
