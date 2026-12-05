# 0028. AI Gateway + Workers AI: saklar per situs & batas biaya

- Status: diterima (2026-12-05)
- Terkait: BLUEPRINT §8 (AI), WORKPLAN Fase 3 tugas 1; izin pemilik 2026-12-05 ("Boleh, batas
  ketat": resource AI hanya untuk staging, production menunggu persetujuan)

## Konteks

Fase 3 menambah fitur AI (asisten admin, terjemahan, index konten, chatbot). Semuanya memakai
Workers AI yang berbayar per pemakaian (10.000 neuron/hari gratis, lalu $0,011 per 1.000
neuron). Butuh satu pintu yang mengatur: di mana AI boleh jalan, per situs boleh atau tidak,
berapa banyak per hari, dan semua panggilan tercatat.

## Keputusan

1. **Paket `@allweb/module-ai`** (hanya `zod`): antarmuka `AiProvider`, penyedia Workers AI
   (lewat binding `AI`), penyedia palsu untuk tes, kuota harian, dan `runAi()` sebagai
   **satu-satunya** jalan memanggil AI. Urutan cek: layanan aktif → modul `ai` situs menyala →
   isian valid (≤ 4.000 karakter) → kuota → panggil. Jawaban dibatasi 512 token.
2. **Selalu lewat AI Gateway.** Gateway `allweb-staging` (dibuat 2026-12-05): log aktif
   (maks 10.000 log, yang lama dihapus), rate limit 30 permintaan/menit, coba ulang 2×, dan
   **batas biaya $0,50/hari**. Setiap panggilan membawa metadata `siteId` + `feature`, jadi
   pemakaian per situs terlihat di dashboard AI Gateway. Autentikasi gateway menyala (wajib
   untuk gateway baru); binding Worker sudah terautentikasi otomatis.
3. **Model default** `@cf/zai-org/glm-4.7-flash`: cepat, multibahasa (ID/EN), murah
   ($0,06/$0,40 per juta token masuk/keluar).
4. **Per environment** (`wrangler.jsonc`): binding `ai` + `AI_GATEWAY_ID=allweb-staging` +
   `AI_DAILY_LIMIT=50` hanya di blok `previews` dan `env.staging`. Production: tanpa binding,
   gateway kosong, kuota 0 → AI mati sampai pemilik menyetujui. Lokal/CI: penyedia palsu
   (`AI_PROVIDER=fake`, hanya berlaku bila `APP_ENV=test`) karena binding AI selalu memanggil
   layanan remote yang berbayar.
5. **Per situs**: modul baru `ai` di Pengaturan → Modul / wizard, **default mati**. Kuota
   harian per situs dihitung di KV `CACHE` (`ai:usage:<siteId>:<YYYY-MM-DD>`, hari UTC = reset
   07.00 WIB, sama dengan Workers AI). Permintaan yang gagal tetap dihitung (lebih aman soal
   biaya).
6. **Admin**: halaman **AI** per situs: status layanan, saklar modul, pemakaian hari ini, dan
   form "Coba AI" (tanpa JavaScript). Isi teks pengguna tidak ditulis ke log Worker.

## Konsekuensi

- Kuota KV bersifat lunak (KV tidak atomik): saat banyak permintaan bersamaan bisa lewat
  sedikit. Batas keras tetap di AI Gateway (rate limit + batas biaya harian semua situs).
- Fitur AI berikutnya cukup memanggil `runAi()` dengan `feature` baru; saklar & kuota otomatis.
- Untuk production: pemilik menyetujui, lalu buat gateway `allweb-production` dengan batas
  sendiri dan isi blok production di `wrangler.jsonc`.
- Worker publik (`apps/web`) belum memakai AI; binding ditambahkan saat chatbot (tugas 5).
