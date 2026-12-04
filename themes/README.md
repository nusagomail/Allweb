# themes

Satu folder per desain. Setiap tema wajib punya `theme.config.ts` (token light/dark, font) dan komponen untuk semua blok inti; blok yang tidak ada akan memakai `_base` (BLUEPRINT §4).

| Tema    | Slug      | Ciri                                                       |
| ------- | --------- | ---------------------------------------------------------- |
| Dasar   | `_base`   | Netral monokrom; acuan & fallback semua tema.              |
| Samudra | `samudra` | Pita laut dalam, tepi ombak, judul serif besar (ADR 0019). |

CSS global tema wajib di-scope dengan kelas di `<html>` (mis. `.t-samudra`), karena CSS semua tema ikut terbundel.

Header semua tema memakai komponen bersama `_base`: `HeaderMenu` (menu ☰ di HP, Popover API tanpa JavaScript) dan `LangSwitch` (ID | EN). Lihat ADR 0022.
