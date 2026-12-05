# @allweb/module-ai

Pintu tunggal fitur AI (ADR 0028). Semua fitur AI (asisten admin, terjemahan, chatbot) wajib
memanggil `runAi()`, supaya saklar per situs, kuota harian, dan log AI Gateway selalu berlaku.

- `src/provider.ts`: `AiProvider`, penyedia Workers AI (selalu lewat AI Gateway, metadata
  `siteId` + `feature`), penyedia palsu untuk tes, batas teks & token.
- `src/quota.ts`: kuota harian per situs di KV (`ai:usage:<siteId>:<YYYY-MM-DD>`, hari UTC).
- `src/service.ts`: `resolveAiSetup(env)`, `runAi()`, `aiStatus()`, pesan galat sederhana.
- `src/assistant.ts`: asisten admin (ADR 0029): ringkasan, saran SEO, draf paragraf, alt gambar;
  menyusun permintaan + merapikan jawaban (murni, teruji). Hasil selalu berupa saran.
- `src/translate.ts`: terjemahan (ADR 0030): daftar teks berurutan → kelompok kecil → JSON
  `t0…tn` → dipasang kembali; kuota dicek cukup untuk seluruh dokumen sebelum mulai.

## Konfigurasi (wrangler.jsonc)

| Variabel         | Arti                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| binding `AI`     | Workers AI. Hanya di `previews` & `env.staging` (production menunggu) |
| `AI_GATEWAY_ID`  | ID AI Gateway. Kosong = AI mati                                       |
| `AI_DAILY_LIMIT` | Permintaan per situs per hari (0–1000). 0 = AI mati                   |
| `AI_PROVIDER`    | `fake` = penyedia palsu, hanya bila `APP_ENV=test` (E2E)              |

Per situs: modul `ai` (Pengaturan → Modul), default mati.
