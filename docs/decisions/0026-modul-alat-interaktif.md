# 0026. Modul alat interaktif & blok `tool` (kalkulator cicilan)

- Status: diterima (2026-12-05)
- Terkait: ADR 0001 (Svelte islands), 0007 (format blok), 0012 (CSP), 0015 (editor)

## Konteks

WORKPLAN Fase 2 tugas 4: kerangka registrasi alat + blok `tool` + 1 kalkulator contoh yang
diatur dari admin. BLUEPRINT: setiap alat = island terdaftar di `packages/modules/tools`
dengan konfigurasi Zod; logika sederhana di browser, logika rahasia/berbasis data lewat API
Worker. Modul bisa dinyalakan per situs.

## Keputusan

1. **Paket `@allweb/module-tools`** (hanya bergantung pada `zod`; Svelte sebagai peer): daftar
   `TOOLS`, schema konfigurasi per alat, logika murni (teruji), dan komponen island.
   `@allweb/blocks` memakai `toolDataSchema` dari paket ini (arah dependensi satu arah:
   blocks → module-tools).
2. **Blok `tool` = union per jenis alat** (`tool: 'loan_calculator' | …`), sama seperti blok
   `embed`. Isian bersama: `title`, `intro`. Aturan antar-isian (mis. jumlah awal di antara
   minimum dan maksimum) dicek di server lewat schema yang sama, dengan pesan berbahasa
   Indonesia pada isian yang salah.
3. **Editor admin**: mekanisme "varian" (`BLOCK_FORMS[*].variants`) dijadikan umum (dipakai
   `embed` dan `tool`); setiap varian punya nilai awal sendiri. Isian angka mendukung desimal
   (`step`) untuk bunga.
4. **Alat pertama: kalkulator cicilan** (anuitas atau flat, IDR/USD, bunga boleh diubah
   pengunjung atau tetap, batas jumlah & jangka waktu, catatan). Dirender server dengan nilai
   awal (tanpa JS tetap terlihat contoh hasil), lalu island `client:visible` (JS dimuat hanya
   saat kalkulator terlihat). Hitungan di browser; **tidak ada data pengunjung yang dikirim**.
   Total = cicilan yang ditampilkan × jumlah bulan, supaya angka di layar konsisten.
5. **Modul `tools` per situs** (Pengaturan → Modul, juga di wizard situs baru, bawaan mati).
   Bila mati, blok `tool` tidak tampil di situs dan editor memberi tahu cara menyalakannya.
6. Teks untuk pengunjung ada di kamus i18n (`tool.loan.*`, id & en); format uang memakai
   `Intl.NumberFormat` sesuai bahasa halaman.

## Konsekuensi

- Menambah alat baru: schema + logika + komponen di `module-tools`, varian form di
  `fields.ts`, pemetaan di `themes/_base/blocks/Tool.astro`, teks di kamus (lihat
  `packages/modules/tools/README.md`).
- Alat yang butuh data rahasia/server kelak memakai endpoint Worker tervalidasi Zod (belum ada).
- Situs yang sudah ada (termasuk staging) perlu menyalakan modul "Alat interaktif" dulu.
