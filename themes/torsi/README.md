# themes/torsi (`@allweb/theme-torsi`)

Tema untuk usaha otomotif: aksesori, cover mobil, bengkel (ADR 0042).

- `theme.config.ts`: abu beton, aksen oranye balap; grotesk sempit (DIN/Bahnschrift) untuk judul.
- `layouts/TorsiLayout.astro`: memakai ulang `BaseLayout` dengan kelas `t-torsi`.
- `blocks/Hero.astro`: pita aspal selebar layar, garis kecepatan miring, jejak tapak ban.
- `styles/theme.css`: CSS global di bawah `.t-torsi`. Warna pita aspal (`.tr-asphalt`, `.cta`)
  dicek kontrasnya oleh `apps/web/test/themes.test.ts`.

Blok & template lain memakai `_base`.
