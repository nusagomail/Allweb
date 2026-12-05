# 0027. Cek performa Fase 2 & budget ukuran aset

- Status: diterima (2026-12-05)
- Terkait: ADR 0021 (Lighthouse CI), 0025 (animasi), 0026 (alat interaktif)

## Konteks

WORKPLAN Fase 2 tugas 5: pastikan budget performa tetap terpenuhi setelah media library, galeri,
video, animasi, dan alat interaktif. Lighthouse hanya mengukur apa yang dimuat tanpa menggulir,
jadi island `client:visible` (kalkulator) tidak pernah ikut terukur.

## Hasil ukur (lokal, preset mobile Lighthouse, median 3 kali)

| Halaman                                  | Perf | A11y | BP  | SEO | Agentic | LCP     | CLS | TBT  |
| ---------------------------------------- | ---- | ---- | --- | --- | ------- | ------- | --- | ---- |
| Demo A `/` (semua blok, termasuk Fase 2) | 100  | 100  | 96* | 100 | 100     | 1,6 dtk | 0   | 0 ms |
| Demo A `/blog`                           | 100  | 100  | 100 | 100 | 100     | 1,1 dtk | 0   | 0 ms |
| Demo A artikel                           | 100  | 100  | 100 | 100 | 100     | 1,1 dtk | 0   | 0 ms |
| Demo A `/en/`                            | 100  | 100  | 96* | 100 | 100     | 1,3 dtk | 0   | 0 ms |
| Demo B `/` (Samudra)                     | 100  | 100  | 100 | 100 | 100     | 1,1 dtk | 0   | 0 ms |

\* Hanya di sandbox: skrip Turnstile (Cloudflare) diblokir jaringan sandbox sehingga muncul error
konsol. Di CI dan situs asli tidak terjadi.

## Temuan & perbaikan

1. **Kalkulator mengirim Zod ke browser**: island mengimpor `loan.ts`, yang juga berisi schema
   Zod → potongan JS 78 KB (23 KB gzip). Hitungan dipindah ke `loan-math.ts` tanpa dependensi;
   Zod tetap hanya di server/admin. Hasil: **5 KB (2,2 KB gzip)**.
2. **Budget ukuran aset baru** (`apps/web/scripts/check-bundle.mjs`, dijalankan di job CI
   "Lighthouse (HP)" setelah build): gzip per file JS ≤ 20 KB, total JS ≤ 40 KB; per file CSS
   ≤ 12 KB, total CSS ≤ 16 KB. Saat ini JS 21 KB total (runtime Svelte 17 KB + toggle tema +
   kalkulator), CSS 6 KB. Library berat yang tidak sengaja masuk ke island akan menggagalkan CI.
3. Gambar & video: `srcset` + lazy load, video `preload="none"` bila ada sampul; CLS tetap 0.

## Tidak diubah (sengaja)

- **Prefetch tautan** (BLUEPRINT §10) belum diaktifkan: menambah permintaan ke Worker (biaya
  per permintaan) sementara HTML sudah di-cache di edge. Pilihan tanpa JS yang cocok dengan CSP
  adalah header `Speculation-Rules`; diaktifkan bila pemilik setuju.
- Runtime Svelte (17 KB gzip) dimuat saat browser senggang untuk tombol tema; tidak memengaruhi
  LCP/TBT. Mengganti tombol tema dengan skrip biasa menyimpang dari ADR 0001, jadi tidak dilakukan.
- CSS semua tema terbundel (6 KB gzip), sesuai ADR registry tema statis.
