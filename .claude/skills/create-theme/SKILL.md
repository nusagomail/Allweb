---
name: create-theme
description: Kontrak dan checklist membuat atau mengubah tema desain situs Allweb di folder themes/ (theme.config.ts, token warna light/dark, layout, blok pengganti, fallback ke _base, CSS ter-scope, kontras WCAG, responsif). Pakai skill ini setiap kali diminta desain/tampilan baru untuk sebuah situs, "tema", "template", "ubah warna/font situs X", atau saat menyentuh file di themes/, walaupun pengguna tidak menyebut kata tema.
---

# Membuat tema

Acuan: BLUEPRINT §4; `themes/_base/README.md`; ADR 0002 (mode warna), 0012 (CSP), 0019 (Samudra =
contoh tema lengkap). Desain: pakai skill **frontend-design** (WORKPLAN), rencanakan dulu
palet/huruf/tata letak lalu kritik sebelum menulis kode.

## Kontrak (apa yang wajib ada)

1. Paket `themes/<slug>/` bernama `@allweb/theme-<slug>` (salin `package.json`, `tsconfig.json`,
   `astro-shim.d.ts` dari `themes/samudra`). Tambahkan sebagai dependency `apps/web`.
2. `theme.config.ts`: `defineTheme({ slug, name, description, colors: { light, dark }, fonts,
radius, contentWidth })`. Semua warna `#rrggbb`.
3. Daftarkan di `apps/web/src/themes/registry.ts` (`define({ config, Layout?, blocks?,
templates? })`) **dan** di `THEME_CATALOG` (`packages/core/src/site-settings.ts`) dengan
   nama & deskripsi yang sama persis. Tes `apps/web/test/themes.test.ts` mengecek keduanya.
4. Ganti hanya yang perlu. Blok/template yang tidak disediakan otomatis memakai `_base`.
   Komponen `_base` yang bisa dipakai ulang: `@allweb/theme-base/blocks/*.astro`
   (`Actions`, `Img`), `@allweb/theme-base/components/*.astro` (`SeoHead`, `SiteNav`).
5. Layout sendiri harus mempertahankan perilaku `BaseLayout`: skrip mode warna inline
   (`COLOR_MODE_INIT_SCRIPT`) sebelum CSS, `<style is:inline set:html={themeCss(theme)}>`
   (hash-nya didaftarkan halaman), `SeoHead`, skip link, `lang-switcher`, `ThemeToggle`
   (`client:idle`), menu header/footer, dan `data-testid` yang sama (`site-name`, `site-nav`,
   `footer-nav`, `lang-switcher`).

## Aturan yang mudah dilanggar

- **CSS global tema wajib di-scope** di bawah kelas pada `<html>` (mis. `.t-samudra`): registry
  statis membuat CSS semua tema terbundel di setiap halaman. Jangan bergantung pada CSS global
  `_base` (bisa tidak ikut).
- Tanpa `<style>`/`style=` inline baru di luar token tema (CSP berbasis hash). CSS di file/`<style>`
  komponen Astro aman.
- Font: utamakan font sistem. Font web wajib self-host + subset dan alasannya ditulis di commit.
  Tidak boleh library berat global; animasi menghormati `prefers-reduced-motion`.
- Layout sendiri wajib mengimpor `@allweb/theme-base/styles/motion.css` dan memberi kelas
  `vt-header` pada header (transisi halaman & util `.reveal`, ADR 0025).
- Warna tambahan di luar token (mis. "pita" Samudra) ditulis sebagai token yang ditimpa dalam
  scope elemen, lalu **ditambah tes kontrasnya** (lihat tes pita Samudra di `themes.test.ts`).
- Kontras: teks/muted/primary vs bg & surface ≥ 4.5:1, onPrimary vs primary ≥ 4.5:1, focus ≥ 3:1,
  untuk light **dan** dark.

## Checklist sebelum PR

- [ ] `pnpm check` lolos (kontras, katalog = registry).
- [ ] Screenshot HP 390px + desktop 1280px, light + dark; tidak ada scroll horizontal.
- [ ] Fokus keyboard terlihat; menu sub (details) tetap bisa dipakai di HP.
- [ ] E2E tema (`apps/web/e2e/theme-<slug>.spec.ts`) bila tema dipakai situs demo; E2E penuh lolos.
- [ ] Tambah URL situs bertema ini ke `apps/web/lighthouserc.cjs` bila ada situs demo-nya.
- [ ] ADR baru `docs/decisions/NNNN-tema-<slug>.md`, `themes/README.md` (tabel tema), PROGRESS.
