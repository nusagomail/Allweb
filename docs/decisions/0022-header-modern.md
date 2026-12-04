# 0022. Header modern: menu ☰ tanpa JavaScript, bahasa ID | EN, ikon mode warna

- Status: diterima (2026-12-04, permintaan pemilik)
- Terkait: ADR 0002 (mode warna), 0006 (i18n), 0012 (CSP), 0017 (menu), 0019 (Samudra)

## Konteks

Pemilik menilai tampilan situs terlalu kuno. Di HP, menu, pilihan bahasa ("English") dan
tombol mode warna (teks "Sistem/Terang/Gelap") memenuhi header. Pemilik meminta ikon untuk
mode warna, tombol bahasa "ID | EN", dan menu ☰ di HP.

## Keputusan

1. **Menu ☰ dengan Popover API** (`popover` + `popovertarget`), bukan island JavaScript:
   tetap zero-JS (CLAUDE.md), aman untuk CSP hash, sudah didukung semua browser modern.
   Esc, klik di luar panel, dan tombol × menutup panel. Komponen bersama
   `themes/_base/components/HeaderMenu.astro`. Pada lebar ≥ 48rem gaya popover ditimpa
   sehingga isi panel tampil sebagai baris header biasa (tombol ☰ disembunyikan).
2. **Pemilih bahasa kapsul** `LangSwitch.astro`: kode bahasa (ID, EN), bahasa aktif
   `aria-current`, nama lengkap ("English") sebagai nama aksesibel. Hanya bahasa yang punya
   versi halaman ini yang ditampilkan.
3. **Mode warna berupa 3 ikon SVG inline** (layar / matahari / bulan) di `@allweb/ui`
   `ThemeToggle.svelte`; label teks tetap lewat `aria-label` + `title`. Tanpa pustaka ikon.
4. Tema `_base` disegarkan: palet monokrom (tombol hitam/putih), header menempel dengan
   efek kaca, item menu aktif berbentuk kapsul, footer berlatar. Tema Samudra memakai
   komponen header yang sama; warnanya ikut token pita.
5. Skill desain `ui-ux-pro-max` dan `frontend-ui-engineering` dipasang
   (docs/skills-inventory.md §2c) untuk arah & kualitas desain berikutnya.

## Akibat

- Tema baru wajib memakai `HeaderMenu` + `LangSwitch` (atau setara) agar perilaku HP sama.
- E2E: di viewport HP, tes membuka panel dulu (`apps/web/e2e/menu.ts`).
- Browser lama tanpa Popover API: panel tidak bisa dibuka di HP (menu tetap tersedia di
  footer bila diisi). Diterima karena dukungan browser sudah luas (Baseline 2024).
