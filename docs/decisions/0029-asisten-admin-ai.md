# 0029. Asisten admin AI (ringkas, SEO, draf, alt gambar)

- Status: diterima (2026-12-05)
- Terkait: ADR 0028 (AI Gateway & `runAi`), 0015/0016 (editor halaman & artikel), 0023 (media)

## Konteks

WORKPLAN Fase 3 tugas 2 / BLUEPRINT §AI: bantu tulis/ringkas artikel, saran meta SEO, dan alt
text otomatis di admin. Pemilik bukan penulis profesional; AI membantu, tetapi isi situs tetap
tanggung jawab pemilik.

## Keputusan

1. **AI hanya memberi saran, tidak pernah menyimpan.** Hasil dimasukkan ke isian editor dan
   ditandai "belum disimpan"; pemilik meninjau lalu menekan **Simpan draf** / **Simpan**.
   Terbit tetap langkah terpisah.
2. **Tugas** (`@allweb/module-ai/assistant`), semua lewat `runAi` (saklar situs, kuota, gateway):
   - _Ringkas dengan AI_ (artikel) → ringkasan ≤ 300 karakter.
   - _Sarankan SEO dengan AI_ (artikel & halaman) → judul ≤ 60 dan deskripsi ≤ 160 karakter,
     diminta dalam format JSON (JSON Schema) lalu dipotong rapi di batas kata.
   - _Bantu tulis dengan AI_ (artikel) → 3–5 paragraf polos dari judul + poin pemilik,
     ditambahkan di akhir isi.
   - _Isi alt dengan AI_ (detail media) → alt ≤ 125 karakter untuk **semua bahasa situs dalam
     satu panggilan**. Gambar yang dikirim: versi WebP terkecil ≥ 400 px (≤ 1,5 MB).
3. **Model**: teks `@cf/zai-org/glm-4.7-flash`; gambar `@cf/google/gemma-4-26b-a4b-it`
   ($0,10/$0,30 per juta token, bisa membaca gambar, multibahasa). Mode "berpikir" model
   dimatikan (`enable_thinking: false`): tugasnya pendek dan mode itu memboroskan token.
4. **Batas per panggilan** (menggantikan angka di ADR 0028): bahan ≤ 12.000 karakter (teks
   artikel dipotong ke 8.000), jawaban ≤ 1.024 token. Bahan dibungkus `<konten>` dan model
   diberi tahu bahwa isinya bukan perintah.
5. **Endpoint** `POST /api/sites/<slug>/ai/assist` (JSON, divalidasi Zod, hanya bahasa aktif
   situs). Alt gambar lewat form biasa di halaman media (tanpa JavaScript). Tombol AI hanya
   tampil bila layanan aktif **dan** modul AI situs menyala; server tetap memeriksa ulang.

## Konsekuensi

- Biaya per klik sangat kecil (ribuan token); kuota harian per situs dan batas gateway tetap
  berlaku untuk semua tombol.
- Teks AI bisa salah: label dan pesan di editor selalu mengingatkan untuk memeriksa dulu.
- Terjemahan AI (tugas 3) memakai pola yang sama (saran → ditinjau → disimpan).
