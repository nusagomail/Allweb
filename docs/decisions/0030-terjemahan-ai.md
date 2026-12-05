# 0030. Terjemahan AI: draf bahasa lain di editor, selalu ditinjau

- Status: diterima (2026-12-05)
- Terkait: BLUEPRINT §i18n ("buat draf terjemahan dengan AI") & §AI, ADR 0028 (`runAi`), 0029

## Konteks

WORKPLAN Fase 3 tugas 3: draf ID↔EN di editor, selalu ditinjau manusia sebelum terbit. Isi
halaman berupa blok (teks, rich text, daftar, gambar, tautan), isi artikel berupa dokumen
Tiptap + FAQ. Terjemahan tidak boleh merusak struktur, tautan, pilihan, atau media.

## Keputusan

1. **Kartu "Terjemahan AI"** di editor halaman & artikel untuk bahasa yang sedang dibuka,
   bila AI aktif untuk situs dan bahasa lain sudah punya isi (draf atau terbit). Pilih bahasa
   asal → **Buat draf terjemahan**. Bila bahasa tujuan sudah berisi, pemilik diminta konfirmasi.
2. **Hanya teks yang diterjemahkan.** `mapBlockText` (`@allweb/blocks`) memakai deskripsi form
   blok: isian `text`, `textarea`, `richtext` (node teks Tiptap, tanda format tetap), keterangan
   galeri, di dalam grup/daftar/varian. Tautan, pilihan, angka, dan media disalin apa adanya.
   Artikel: judul, ringkasan, SEO, isi (node teks), FAQ.
3. **Alur**: editor mengumpulkan teks berurutan → `POST /ai/assist` `task: 'translate'` →
   `runTranslate` membagi ke kelompok (≤ 25 teks, ≤ 3.000 karakter), setiap kelompok satu
   panggilan AI dengan jawaban JSON (`t0…tn`) → hasil dipasang kembali di posisi yang sama.
   Spasi di tepi teks dipertahankan. Batas: 500 teks, 60.000 karakter per dokumen.
4. **Kuota**: setiap kelompok = 1 permintaan. Sebelum mulai dicek sisa kuota cukup untuk
   seluruh dokumen (tidak berhenti di tengah). Fitur `translate` tercatat di log AI Gateway.
5. **Hasil = draf yang belum disimpan**: pemilik meninjau, menekan **Simpan draf**, lalu
   menerbitkan seperti biasa. Tidak ada terjemahan otomatis saat terbit.

## Konsekuensi

- Teks yang dipecah oleh format (mis. sebagian kalimat tebal) diterjemahkan per potongan;
  model diberi tahu bahwa potongan berurutan dari satu halaman, tetapi hasilnya perlu dicek.
- Artikel panjang memakai beberapa permintaan kuota (±1 per 3.000 karakter).
- Alt gambar per bahasa tetap lewat "Isi alt dengan AI" di media (ADR 0029).
