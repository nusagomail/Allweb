# 0021 — Lighthouse CI dengan budget performa

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §3, §11 & §14 (Fase 1), WORKPLAN Fase 1 tugas 19

## Konteks

BLUEPRINT menargetkan Core Web Vitals hijau di mobile (LCP < 2,5 dtk, CLS < 0,1, INP < 200 ms)
dan "Lighthouse mobile ≥ 90 di semua kategori". Build harus gagal bila target ini tidak
terpenuhi. Tes Playwright 3 viewport (HP, tablet, desktop) sudah berjalan di CI sejak Fase 0.

## Keputusan

1. **`@lhci/cli`** dipasang sebagai devDependency `apps/web` saja. Paket ini hanya dipakai
   di CI/lokal dan tidak masuk bundle Worker.
2. **Halaman yang diukur:** 5 URL yang mewakili semua template dan kedua tema:
   - Demo A (tema Dasar): beranda dengan semua blok inti, daftar blog, artikel, dan `/en/`;
   - Demo B (tema Samudra): beranda.

   Setiap URL diukur 3 kali dan nilai median yang dipakai. Server yang diukur adalah build
   produksi (`astro preview`, runtime workerd) dengan seed lokal.

3. **Budget (error, bukan peringatan):**
   - skor ≥ 0,9 untuk performance, accessibility, best-practices, SEO, dan agentic-browsing
     (relevan untuk GEO);
   - LCP ≤ 2500 ms, CLS ≤ 0,1, TBT ≤ 200 ms (TBT menggantikan INP, yang tidak bisa diukur
     di lab).
4. **Job CI terpisah "Lighthouse (HP)"** memakai Chromium dari Playwright. Laporan disimpan
   sebagai artifact CI dan **tidak** diunggah ke temporary-public-storage. Data tetap privat
   dan tidak butuh token.

## Konsekuensi

- Pengukuran lokal saat ADR ini dibuat: semua halaman 96–100, LCP sekitar 0,9–1,1 dtk,
  CLS 0, TBT 0.
- Template atau tema baru yang penting perlu ditambahkan ke daftar URL di
  `apps/web/lighthouserc.cjs`.
- Mengukur di runner CI bisa sedikit fluktuatif. Median 3 kali ukur meredamnya; jangan
  menurunkan budget hanya untuk membuat CI hijau.
