# 0005: Alur deploy: main → staging otomatis, production lewat branch `production`

- **Status:** Diterima (pemilik menyerahkan pilihan ke Claude, 2026-12-03). Menjabarkan WORKPLAN Fase 0 tugas 8 dan BLUEPRINT §3 (CI/CD).
- **Konteks:** Sebelumnya setiap merge ke `main` langsung tayang di production tanpa sempat dicek. WORKPLAN mewajibkan persetujuan pemilik untuk deploy production, dan Fase 0 meminta deploy otomatis ke staging.
- **Keputusan:**
  - **Pemeriksaan:** GitHub Actions (`.github/workflows/ci.yml`) menjalankan format, typecheck, lint, tes unit, build, dan E2E 3 viewport di setiap PR dan push ke `main`. Tanpa secret.
  - **Preview per PR:** Workers Builds pada Worker `allweb` (`npx wrangler preview`), resource staging.
  - **Staging:** Worker `allweb-staging` dibangun otomatis dari `main` dengan `CLOUDFLARE_ENV=staging`. Deploy command menjalankan migrasi D1 staging dulu (`wrangler d1 migrations apply DB --remote`), baru `wrangler deploy`. Kalau migrasi gagal, deploy dibatalkan.
  - **Production:** Worker `allweb` dibangun hanya dari branch `production`. Rilis dilakukan dengan memajukan `production` ke commit `main` yang sudah dicek di staging, **hanya setelah pemilik setuju**. Migrasi production dijalankan manual sebelum rilis (lihat `docs/deploy.md`).
- **Alternatif yang ditolak:** Deploy lewat GitHub Actions + API token. Ditolak karena butuh secret di GitHub, sedangkan Workers Builds sudah tersambung dan tidak butuh secret.
- **Konsekuensi:** Production tidak berubah sampai ada rilis eksplisit. Preview juga dibuat untuk `main` (memakai resource staging), dan itu tidak berbahaya.
