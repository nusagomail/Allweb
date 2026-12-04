# 0019 — Tema kedua: Samudra

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §4 & §14 (Fase 1), WORKPLAN Fase 1 tugas 17, ADR 0002 (mode warna),
  ADR 0003 & 0012 (CSP)

## Konteks

Fase 1 butuh tema kedua yang desainnya **berbeda jelas** dari `_base` (netral), sekaligus
menguji kontrak tema: registry statis, fallback blok/template ke `_base`, token light/dark,
tanpa library atau font berat.

## Keputusan

1. **Tema `samudra`** (`themes/samudra`, paket `@allweb/theme-samudra`) untuk usaha pesisir,
   penginapan, dan wisata:
   - halaman berwarna "kabut laut", sementara header, hero, dan footer berupa **pita laut dalam**
     dengan **tepi ombak** (SVG inline kecil, `aria-hidden`);
   - judul memakai serif buku dan isi memakai sans humanis. Keduanya font sistem, jadi tidak ada
     unduhan;
   - tombol berbentuk kapsul dan sudut membulat besar;
   - satu warna hangat ("matahari", `#f2b35b`) hanya dipakai untuk aksi di atas pita.
2. **Yang diganti** hanya `Layout`, blok `hero`, dan CSS global tema. Blok dan template lain
   memakai `_base` (dengan token Samudra). `_base` kini mengekspor `blocks/*.astro` supaya
   tema lain bisa memakai ulang `Actions` dan `Img`.
3. **Warna pita = token yang ditimpa** di dalam elemen `.sm-tide`, sehingga komponen bersama
   (menu, tombol mode warna, tombol aksi) otomatis ikut warna pita tanpa kode khusus. Di mode
   gelap, warna pita sedikit lebih terang lewat `light-dark()` (di dalam `@supports`). Tes unit
   membaca nilai pita dari `styles/theme.css` dan mengecek kontras WCAG AA untuk light dan dark.
4. **CSS tema wajib ter-scope** di bawah kelas `<html class="t-samudra">`. Karena registry
   statis, CSS semua tema ikut terbundel di setiap halaman. Scope mencegah gaya bocor ke situs
   bertema lain. CSS ini berupa file eksternal (`'self'`), jadi tidak perlu hash CSP baru.
   Token tetap memakai `<style>` inline + hash seperti biasa (ADR 0012).
5. **Situs demo**: Demo B (`situs-b.localhost`) memakai Samudra di seed lokal; Demo A tetap
   `_base`. Tema bisa dipilih di admin (Pengaturan → Tampilan) karena `THEME_CATALOG` diperbarui.

## Konsekuensi

- Menambah tema berikutnya cukup mengikuti pola ini: paket di `themes/`, kelas scope di
  `<html>`, daftar di registry dan `THEME_CATALOG` (tes memastikan keduanya sama).
- Ukuran CSS per halaman bertambah sedikit untuk setiap tema. Pantau terus ukurannya;
  bila tema sudah banyak, pertimbangkan memecah CSS per tema.
