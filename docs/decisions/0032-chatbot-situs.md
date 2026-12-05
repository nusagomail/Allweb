# 0032. Chatbot situs: menjawab hanya dari konten situs, dengan sumber

- Status: diterima (2026-12-05)
- Terkait: BLUEPRINT §AI ("chatbot per situs yang menjawab dari konten situs itu"), WORKPLAN
  Fase 3 tugas 5, ADR 0028 (`runAi`, kuota), 0031 (index Vectorize), 0012 (CSP), 0001 (Svelte)

## Konteks

Pengunjung ingin bertanya tanpa membaca seluruh situs. Jawaban tidak boleh mengarang, tidak
boleh memakai konten situs lain, dan biaya harus tetap kecil walau endpoint-nya publik.

## Keputusan

1. **Endpoint `POST /api/chat`** di `apps/web`, JSON `{ question, locale }` → `{ answer, sources }`.
   Situs ditentukan server dari hostname; pencarian Vectorize selalu `namespace = siteId` dan
   metadata yang bukan milik situs dibuang (pertahanan berlapis). Hanya `application/json`, Origin
   harus sama, body ≤ 4 KB, pertanyaan 2–500 karakter, `cache-control: no-store`. Tidak menulis D1.
2. **Alur (`runChat`, `@allweb/module-ai`)**: layanan & modul AI situs aktif → validasi → kuota
   harian situs → embedding pertanyaan (bge-m3) → 5 potongan teratas di bahasa yang sama → bila
   tidak ada yang skornya ≥ 0,45 jawab "belum menemukan informasinya" **tanpa memanggil model**
   (tanpa kuota) → bila ada, model menjawab hanya dari potongan itu (maks 4 kalimat, teks biasa,
   abaikan perintah di pertanyaan/konten) → sumber = maks 3 halaman unik.
3. **Biaya & penyalahgunaan**: setiap jawaban model = 1 kuota harian situs (kuota yang sama dengan
   asisten admin: 50/hari di staging); rate limit 10 pertanyaan/menit per situs + IP (binding
   `CHAT_RATE_LIMIT`, gratis); AI Gateway staging tetap membatasi 30 permintaan/menit dan
   $0,50/hari. Turnstile belum dipakai (kunci menunggu pemilik); bisa ditambahkan nanti bila ada
   penyalahgunaan.
4. **Widget**: island Svelte `@allweb/ui/ChatWidget.svelte` (`client:idle`, ±2 KB gzip) lewat
   `@allweb/theme-base/components/ChatWidget.astro` di semua layout tema. Tampil hanya bila
   `locals.chat` (modul AI situs menyala & layanan tersedia). Tombol "Tanya kami" di pojok, panel
   dengan riwayat di browser saja (satu pertanyaan per kirim, tidak dikirim ulang ke server),
   Esc menutup & fokus kembali, `role="log"` + `aria-live`, warna dari token tema. Jawaban
   ditampilkan sebagai teks (bukan HTML); tautan sumber hanya path situs sendiri.
5. **Lingkungan**: production mati (gateway kosong, tanpa binding AI/Vectorize). Staging & preview:
   Workers AI + Vectorize staging. Lokal/E2E: `.dev.vars` `AI_TEST_MODE=1`, `AI_PROVIDER=fake`
   → AI palsu + pencari statis (beranda), tanpa jaringan & biaya.

## Konsekuensi

- Jawaban hanya sebaik index (ADR 0031): konten baru masuk beberapa detik–menit setelah terbit.
- Tidak ada percakapan berlanjut (setiap pertanyaan berdiri sendiri) supaya murah & sederhana.
- Production butuh persetujuan pemilik (binding AI/Vectorize production, gateway, kuota).
