# 0025. Animasi & transisi: CSS saja, hormati "kurangi gerakan"

- Status: diterima (2026-12-05)
- Terkait: ADR 0001 (Svelte islands), 0007 (format blok), 0012 (CSP berbasis hash)

## Konteks

WORKPLAN Fase 2 tugas 3: View Transitions, util animasi CSS/scroll, dukungan
`prefers-reduced-motion`; library animasi hanya dimuat per tema/blok. BLUEPRINT juga
menyebut blok `animated_section`. Aturan proyek: zero-JS by default, CSP berbasis hash
(tanpa skrip/style inline baru).

## Keputusan

1. **Transisi antar halaman = View Transitions lintas dokumen** (CSS
   `@view-transition { navigation: auto; }`), bukan `<ClientRouter />` Astro. ClientRouter
   menyuntikkan skrip dan menukar `<head>`, bertabrakan dengan CSP hash dan skrip mode warna;
   versi CSS tidak butuh JavaScript sama sekali. Browser yang belum mendukung cukup berpindah
   halaman biasa. Header diberi `view-transition-name: site-header` (kelas `vt-header`) supaya
   tetap diam saat isi halaman berganti.
2. **Util animasi** di `themes/_base/styles/motion.css` (diimpor `BaseLayout` dan layout
   Samudra): kelas `.reveal` / `.reveal-stagger` dengan varian `--fade`, `--zoom`, `--slide`,
   memakai **scroll-driven animation** (`animation-timeline: view()`). Tanpa
   IntersectionObserver, tanpa JS.
3. **Semua gerak hanya di dalam `@media (prefers-reduced-motion: no-preference)`**, dan
   util reveal juga di dalam `@supports (animation-timeline: view())`. Akibatnya: pengguna yang
   memilih "kurangi gerakan" atau browser lama melihat konten **langsung tampil penuh**; konten
   tidak pernah tersembunyi menunggu animasi.
4. **Blok `animated_section`** (v1): judul, teks, gambar (kiri/kanan), hingga 6 poin, pilihan
   efek (`fade-up`, `fade`, `zoom`, `slide`). Render statis + kelas util di atas.
5. **Tanpa library animasi** saat ini. Bila kelak tema/blok butuh library (mis. GSAP), library
   itu dimuat **hanya** oleh tema/blok tersebut (island `client:visible`), bukan global, dan
   alasannya ditulis di commit (aturan dependency berat).
6. Prefetch Astro **tidak** diaktifkan sekarang (menambah skrip ke setiap halaman); dinilai
   ulang di tugas cek performa.

## Konsekuensi

- Tema baru wajib mengimpor `@allweb/theme-base/styles/motion.css` dan memberi kelas
  `vt-header` pada header-nya (dicatat di skill `create-theme`).
- Efek muncul-saat-digulir hanya di browser yang mendukung `animation-timeline` (Chromium,
  Safari terbaru); lainnya tetap tampil normal tanpa efek.
- E2E `apps/web/e2e/motion.spec.ts` memeriksa animasi aktif, mati saat "kurangi gerakan", dan
  nama transisi header di kedua tema.
