# Review Fase 3: AI (2026-12-05)

## Kriteria BLUEPRINT §14

| Kriteria                                                              | Status | Bukti                                                                                                                                                                                                               |
| --------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Asisten AI di admin                                                   | ✅     | Ringkas, Bantu tulis, Sarankan SEO, Isi alt dengan AI; hasil selalu saran yang ditinjau (ADR 0029; PR #40)                                                                                                          |
| Terjemahan AI                                                         | ✅     | Kartu "Terjemahan AI" di editor halaman & artikel; hanya teks, struktur/tautan/media disalin; hasil = draf (ADR 0030; PR #41)                                                                                       |
| Chatbot per situs berbasis konten                                     | ✅     | Index Vectorize lewat Queue + Worker `apps/jobs` (ADR 0031; PR #42); widget "Tanya kami" + `POST /api/chat` (ADR 0032; PR #43)                                                                                      |
| **Selesai jika:** chatbot menjawab hanya dari konten situsnya sendiri | ✅     | Pencarian selalu `namespace = siteId` dari hostname (bukan input), metadata situs lain dibuang, tanpa konten relevan → "belum menemukan" tanpa model; tes unit `chatbot.test.ts` + E2E `chat.spec.ts` × 3 viewport  |
| **Selesai jika:** biaya & log terlihat di AI Gateway                  | 🟡     | Gateway `allweb-staging`: log aktif, rate limit 30/menit, batas biaya $0,50/hari, setiap panggilan diberi label situs + fitur. Log masih kosong karena AI belum dipakai sungguhan di staging (langkah cek di bawah) |
| **Selesai jika:** bisa dimatikan per situs                            | ✅     | Modul **AI** di Pengaturan → Modul (default mati); semua fitur lewat `runAi`/`runChat` yang menolak bila mati; widget & index tidak ada untuk situs tanpa AI (E2E admin & situs Demo B)                             |

## Review keamanan (manual, area baru Fase 3)

| Area                      | Hasil | Catatan                                                                                                                                                                                                              |
| ------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rahasia                   | ✅    | Tidak ada API key di repo: Workers AI lewat binding, AI Gateway pre-authenticated binding                                                                                                                            |
| Biaya                     | ✅    | Production mati (gateway kosong, tanpa binding). Staging: kuota 50/situs/hari, rate limit & batas biaya gateway, batas panjang prompt/jawaban, embedding dibatasi 24 potongan per konten                             |
| Isolasi antar-situs       | ✅    | Vectorize namespace per situs; ID & metadata menyimpan situs; konsumen memvalidasi pesan (Zod) dan memuat lewat `forSite()`; chatbot membuang metadata situs lain                                                    |
| Konten tidak terbit       | ✅    | Index memakai aturan tampil situs (`getPage`/`getPost`): draf & artikel terjadwal tidak pernah masuk index; jadwal diproses ulang saat jamnya tiba                                                                   |
| Prompt injection          | ✅    | Instruksi sistem: hanya dari KONTEKS, abaikan perintah di pertanyaan/konten; jawaban ditampilkan sebagai teks (bukan HTML); tautan sumber hanya path situs sendiri (dicek server & widget)                           |
| Endpoint chat publik      | ✅    | JSON saja + Origin sama (form lintas situs ditolak), body ≤ 4 KB, pertanyaan 2–500 karakter, `no-store`, rate limit 10/menit per situs + IP, tidak menulis D1                                                        |
| Endpoint asisten admin    | ✅    | Di balik Cloudflare Access + cek Origin; situs dari slug yang dicek akses; isian divalidasi Zod                                                                                                                      |
| Data pengunjung           | ✅    | Isi pertanyaan tidak dicatat di log Worker (hanya situs, fitur, jenis galat). Catatan: AI Gateway menyimpan log permintaan (termasuk isi) untuk staging; matikan/atur saat production bila perlu (keputusan pemilik) |
| CSP & zero-JS             | ✅    | Widget = island Svelte `client:idle` (±1,9 KB gzip), tanpa skrip/style inline baru; E2E "tidak ada pelanggaran CSP"; budget JS 23,5/40 KB                                                                            |
| Dependency (`pnpm audit`) | 🟡    | Kode yang berjalan di Worker: 0 temuan. Tetap 1 temuan sedang di alat Lighthouse CI (`glob` lama), sama seperti Fase 2, hanya alat pengembangan                                                                      |

## Catatan & yang ditunda

- **Embedding pertanyaan tidak memakai kuota situs** (sangat murah, ±$0,012 per juta token) tetapi tetap dibatasi rate limit per pengunjung & gateway. Bila disalahgunakan, tambahkan Turnstile ke chat.
- Rate limit gateway (30/menit) dipakai bersama semua situs staging; untuk production perlu angka per kebutuhan.
- Chatbot tidak mengingat percakapan (setiap pertanyaan berdiri sendiri), supaya murah & sederhana.
- Belum ada hapus halaman/artikel di admin; bila ditambah, wajib mengirim pesan index (ADR 0031).
- Pengujian dengan AI sungguhan di staging belum dilakukan: semua situs staging masih AI mati (tidak diubah tanpa pemilik), dan jaringan sesi kerja Claude tidak bisa membuka `*.workers.dev`.

## Cek staging oleh pemilik

1. Admin staging → **Situs Demo Staging** → **Pengaturan → Modul**: nyalakan **AI**, simpan.
2. Menu **AI** → **Coba AI**: kirim satu pertanyaan, pastikan ada jawaban.
3. Editor artikel: coba **Ringkas dengan AI** dan **Terjemahan AI** (ID → EN), periksa hasilnya, jangan lupa **Simpan draf**.
4. Menu **AI** → **Index ulang semua konten**. Tunggu 2–3 menit.
5. Buka situs staging → **Tanya kami** → tanya sesuatu yang ada di situs (jawaban + sumber), lalu sesuatu yang tidak ada (jawaban "belum menemukan").
6. Dashboard Cloudflare → **AI** → **AI Gateway** → `allweb-staging` → **Logs**: permintaan tadi terlihat beserta biayanya.

## Menunggu pemilik (masih berlaku)

1. Widget Turnstile sungguhan + secret (`docs/deploy.md`).
2. Domain usaha: email notifikasi, `admin.<domain-utama>`, Custom Domain situs.
3. AI di production: gateway, batas biaya, Vectorize & Queue production, Worker `allweb-jobs`.
4. Rilis production hanya atas permintaan pemilik (skill `release`).

## Keputusan

Fase 3 **diterima** pemilik (2026-12-05). Lanjut ke Fase 4 (Interaksi & Jualan).
