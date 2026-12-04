---
name: create-block
description: Langkah baku menambah atau mengubah tipe blok konten Allweb (schema Zod di packages/blocks, form editor admin, render di tema _base, demo, tes, E2E). Pakai skill ini setiap kali diminta "blok/bagian/section baru" untuk halaman (mis. tabel harga, peta, tim, video, kalkulator), menambah field ke blok yang ada, atau mengubah bentuk data blok — walaupun kata "blok" tidak disebut.
---

# Membuat atau mengubah blok

Blok = amplop `{ id, type, v, data }`; `data` divalidasi Zod. Acuan: BLUEPRINT §7, ADR 0007
(format blok), ADR 0015 (editor). Contoh sederhana untuk ditiru: `stats`.

## File yang disentuh (blok baru `<tipe>`)

1. **Schema**: `packages/blocks/src/definitions.ts`
   - tambah ke `blockDataSchemas` (pakai `z.strictObject`, helper `shortText`/`longText`/
     `hrefSchema`/`imageRefSchema`/`actionSchema` dari `common.ts`; batasi panjang & jumlah item);
   - tambah `BLOCK_VERSIONS[<tipe>] = 1`.
     Input apa pun dari admin/DB lewat schema ini, jadi semua batas keamanan ada di sini
     (URL lewat `hrefSchema`, HTML tidak pernah disimpan mentah).
2. **Form editor admin**: `packages/blocks/src/fields.ts` (label Indonesia, jenis isian, nilai
   awal). Tes `packages/blocks/test/fields.test.ts` gagal bila field schema dan form tidak cocok.
   Editor (`apps/admin/src/components/editor/BlockEditor.svelte`) membaca spesifikasi ini, jadi
   biasanya tidak perlu diubah kecuali jenis isian baru.
3. **Render di `_base`**: `themes/_base/blocks/<Nama>.astro` (props `{ block, ctx, first }`;
   bungkus dengan `Section.astro`) dan daftarkan di `themes/_base/blocks/index.ts`. Tanpa JS;
   kalau butuh interaksi → island Svelte `client:visible`/`client:idle` (ADR 0001). Gambar lewat
   `Img.astro`. Teks pakai token CSS tema (`var(--color-*)`).
   Tema lain otomatis memakai komponen ini sampai mereka menyediakan sendiri.
4. **JSON-LD / GEO** (bila relevan, mis. FAQ): `packages/blocks/src/json-ld.ts`.
5. **Demo**: tambahkan ke `packages/blocks/src/demo.ts` (id & en), lalu regenerasi seed:
   `UPDATE_SEED=1 pnpm --filter @allweb/db test`.
6. **Tes**:
   - unit `packages/blocks/test/blocks.test.ts` (data valid, batas, input jahat ditolak);
   - E2E: tambahkan tipe ke daftar `BLOCK_TYPES` di `apps/web/e2e/blocks.spec.ts`;
   - E2E admin bila ada jenis isian baru (`apps/admin/e2e/editor.spec.ts`).

## Mengubah blok yang sudah ada

- **Kompatibel** (field opsional baru, batas dilonggarkan): ubah schema + `fields.ts` +
  komponen; `v` tetap.
- **Tidak kompatibel** (ganti nama/bentuk field, field wajib baru): naikkan `v` di
  `BLOCK_VERSIONS`. `parseBlocks()` akan **melewati** blok versi lama, jadi data tersimpan harus
  dimigrasi dulu (belum ada kerangka migrasi blok: buat skrip/SQL migrasi data + ADR, uji di
  staging). Lebih baik hindari perubahan tidak kompatibel bila bisa.

## Selesai bila

- [ ] `pnpm check` + E2E web & admin lolos; Lighthouse lokal tetap dalam budget bila blok
      menambah aset/JS (`pnpm --filter @allweb/web lighthouse`).
- [ ] Tampil benar di HP & desktop, light & dark, dan di tema non-`_base` (mis. Samudra).
- [ ] ADR bila ada keputusan baru; `docs/PROGRESS.md` diperbarui.
