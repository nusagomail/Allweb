# themes

Satu folder per desain. Setiap tema wajib punya `theme.config.ts` (token light/dark, font) dan komponen untuk semua blok inti; blok yang tidak ada akan memakai `_base` (BLUEPRINT §4).

| Tema    | Slug      | Ciri                                                                                |
| ------- | --------- | ----------------------------------------------------------------------------------- |
| Dasar   | `_base`   | Netral monokrom; acuan & fallback semua tema.                                       |
| Samudra | `samudra` | Pita laut dalam, tepi ombak, judul serif besar (ADR 0019).                          |
| Kode    | `kode`    | Jendela editor kode, aksen kobalt; jasa web development (ADR 0042).                 |
| Torsi   | `torsi`   | Pita aspal, garis kecepatan oranye, judul miring; otomotif (ADR 0042).              |
| Baja    | `baja`    | Gambar teknik tangki, kertas milimeter, paku keling; teknik & fabrikasi (ADR 0042). |

CSS global tema wajib di-scope dengan kelas di `<html>` (mis. `.t-samudra`), karena CSS semua tema ikut terbundel.

Header semua tema memakai komponen bersama `_base`: `HeaderMenu` (menu ☰ di HP, Popover API tanpa JavaScript) dan `LangSwitch` (ID | EN). Lihat ADR 0022.

Tema industri (ADR 0042) memakai ulang `BaseLayout` lewat prop `htmlClass` (mis. `t-kode`) dan hanya mengganti blok yang perlu (biasanya Hero) + CSS ter-scope. Warna khusus di CSS tema (token yang ditimpa dalam scope elemen) otomatis dicek kontrasnya oleh `apps/web/test/themes.test.ts`.
