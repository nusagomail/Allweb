# Review Fase 2: Konten Kaya (2026-12-05)

## Kriteria BLUEPRINT §14

| Kriteria                                                    | Status | Bukti                                                                                                                                                                                           |
| ----------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Media library                                               | ✅     | Unggah ke R2 (gambar + video), folder, cari, alt per bahasa, titik fokus, versi WebP dibuat di browser, hapus aman (ADR 0023, 0024; PR #33, #34)                                                |
| Animasi & transisi                                          | ✅     | View Transitions CSS lintas halaman, util muncul-saat-digulir, hormat "kurangi gerakan", tanpa library (ADR 0025; PR #35)                                                                       |
| Blok tambahan                                               | ✅     | `video`, `animated_section`, `tool`, galeri lanjutan (kisi/susun/geser, keterangan, tampilan besar tanpa JS) (PR #34–#36)                                                                       |
| Modul tools (contoh: 1 kalkulator)                          | ✅     | `@allweb/module-tools` + blok `tool` + Kalkulator cicilan, diatur dari admin, modul per situs (ADR 0026; PR #36)                                                                                |
| **Selesai jika:** unggah & pakai media dari admin           | ✅     | Halaman Media admin; isian gambar/video di editor blok memilih dari media library; E2E admin `media.spec.ts`                                                                                    |
| **Selesai jika:** 1 alat interaktif terpasang di situs demo | 🟡     | Terpasang di Situs Demo A (lokal/CI, E2E `tools.spec.ts`). Di staging: pemilik menyalakan modul & menambah blok (langkah di bawah), karena konten demo staging tidak di-seed ulang (destruktif) |
| **Selesai jika:** performa tetap memenuhi budget            | ✅     | Lighthouse CI lolos di setiap PR; lokal skor 100, LCP ≤ 1,6 dtk, CLS 0, TBT 0; budget ukuran aset baru (ADR 0027; PR #37)                                                                       |

## Review keamanan (manual, area baru Fase 2)

| Area                      | Hasil | Catatan                                                                                                                                                                                                                                           |
| ------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unggah gambar             | ✅    | Jenis diperiksa dari isi file (magic bytes), bukan nama/MIME kiriman; maks 15 MB (versi 5 MB); key R2 berawalan id situs                                                                                                                          |
| Unggah video              | ✅    | Hanya MP4/WebM dari byte awal **sebelum** menulis; `Content-Length` wajib, maks 90 MB, `FixedLengthStream` menolak body yang tidak sesuai; dialirkan ke R2 (tidak ditahan di memori)                                                              |
| Penyajian media (`Range`) | ✅    | Parser ketat (`bytes=a-b`), 416 untuk rentang di luar ukuran; hanya tipe aman, `nosniff` + CSP sandbox                                                                                                                                            |
| Isian media di blok       | ✅    | Server memastikan isian video hanya video & isian gambar hanya gambar, dan media milik situs yang sama                                                                                                                                            |
| Galeri tampilan besar     | ✅    | Popover API bawaan browser, tanpa skrip/`style` inline (CSP hash tetap)                                                                                                                                                                           |
| Animasi                   | ✅    | CSS saja; tidak ada skrip baru                                                                                                                                                                                                                    |
| Alat interaktif           | ✅    | Konfigurasi divalidasi Zod ketat (isian asing ditolak, batas angka, aturan antar-isian); teks dirender Svelte (ter-escape); hitungan di browser, tidak ada data pengunjung yang dikirim; tidak tampil bila modul mati                             |
| CSP                       | ✅    | E2E "tidak ada pelanggaran CSP" kini juga menghidrasi island `client:visible`                                                                                                                                                                     |
| Admin: CSRF & akses       | ✅    | Endpoint baru (media, video) di balik Access + cek `Origin` middleware                                                                                                                                                                            |
| Isolasi antar-situs       | ✅    | Query media lewat `forSite()`; pemindai `tenant-guard.test.ts` lolos                                                                                                                                                                              |
| Dependency (`pnpm audit`) | 🟡    | 1 temuan sedang: `glob` lama di alat Lighthouse CI (`@lhci/cli → chrome-launcher → rimraf`). Hanya alat pengembangan, tidak ikut ke Worker; versi perbaikan tidak kompatibel dengan `rimraf` 3. Diterima; dicek ulang saat `@lhci/cli` diperbarui |

## Catatan & yang ditunda

- **Cloudflare Stream** (video besar) ditunda: berbayar, perlu persetujuan pemilik (ADR 0024).
- **Prefetch tautan** belum aktif: menambah permintaan Worker, perlu persetujuan pemilik (ADR 0027).
- Galeri tampilan besar tanpa tombol sebelumnya/berikutnya (perlu JS) (ADR 0024).
- Efek muncul-saat-digulir hanya di browser yang mendukung `animation-timeline`; lainnya tampil normal.

## Cek staging oleh pemilik

1. Admin staging → pilih **Situs Demo Staging** → **Media**: unggah 1 foto dan 1 video pendek (MP4).
2. **Pengaturan → Modul**: centang **Alat interaktif**, simpan.
3. Editor beranda: tambah blok **Galeri**, **Video**, **Bagian beranimasi**, dan **Alat interaktif**
   (kalkulator cicilan), pakai media yang tadi diunggah → **Simpan draf** → **Pratinjau** → **Terbitkan**.
4. Buka situs staging di HP: foto & video tampil, galeri bisa diperbesar, bagian beranimasi muncul
   saat digulir, kalkulator berubah saat jumlah/jangka waktu diganti.

## Menunggu pemilik (dari Fase 1, masih berlaku)

1. Widget Turnstile sungguhan + secret (`docs/deploy.md`).
2. Domain usaha: email notifikasi, `admin.<domain-utama>`, Custom Domain situs.
3. Rilis production hanya atas permintaan pemilik (skill `release`).

## Keputusan

Fase 2 **diterima** pemilik (2026-12-05). Pemilik memasang kalkulator di situs demo staging
sendiri. Lanjut ke Fase 3 (AI).
