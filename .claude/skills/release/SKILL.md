---
name: release
description: Checklist rilis Allweb dari main ke production — CI hijau, budget Lighthouse, staging/preview dicek pemilik, migrasi D1 aman, majukan branch production, verifikasi, rencana mundur. Pakai skill ini setiap kali ada kata "rilis", "deploy production", "go live", "naikkan ke production", "publish situs ke domain asli", atau saat menutup sebuah fase.
---

# Rilis ke production

Alur (ADR 0005, `docs/deploy.md`): PR → preview · merge `main` → staging otomatis ·
branch `production` → production. **Production hanya setelah pemilik menyetujui secara
eksplisit di percakapan ini** (CLAUDE.md). Persetujuan rilis sebelumnya tidak berlaku lagi.

## 1. Sebelum minta persetujuan

- [ ] CI `main` hijau di commit yang akan dirilis: "Format, typecheck, lint, tes",
      "E2E (HP, tablet, desktop)", "Lighthouse (HP)", dan build staging (`allweb-staging`,
      `allweb-admin-staging`).
- [ ] Daftar perubahan sejak rilis terakhir: `git log --oneline origin/production..origin/main`.
- [ ] Migrasi baru? `git diff --stat origin/production..origin/main -- packages/db/migrations`.
      Untuk tiap migrasi: aman untuk data lama, sudah jalan di staging, ada rencana rollback
      (skill `db-change`).
- [ ] Secret/var production yang dibutuhkan fitur baru sudah ada (Turnstile, email, `ACCESS_AUD`
      ...). Jangan pernah minta pemilik menempel secret di chat; beri langkah `wrangler secret put`.
- [ ] Production punya situs & domain yang benar (tanpa itu `allweb.nusagomail.workers.dev`
      menampilkan 404) — skill `add-site`.

## 2. Minta persetujuan pemilik

Ringkas dalam bahasa Indonesia sederhana: apa yang berubah untuk pengunjung/admin, risiko,
apa yang perlu mereka cek di staging (beri URL), dan apa yang terjadi bila ada masalah.
Tunggu jawaban "ya" yang jelas.

## 3. Eksekusi (setelah disetujui)

1. Bila ada migrasi: terapkan ke D1 production dulu
   (`cd apps/web && npx wrangler d1 migrations apply allweb-production --remote`, butuh
   kredensial — bila tidak ada, minta pemilik menjalankannya dengan langkah bernomor).
2. Majukan branch production (fast-forward, tanpa force):
   `git push origin <sha-main>:refs/heads/production`.
3. Pantau Workers Builds `allweb` sampai sukses
   (`gh api repos/nusagomail/Allweb/commits/<sha>/check-runs`).

## 4. Verifikasi & catat

- [ ] Halaman utama tiap situs production 200, mode gelap/terang, kedua bahasa, form kontak.
- [ ] `robots.txt`/`sitemap.xml` production mengizinkan pengindeksan (skill `seo-geo-check`).
- [ ] Catat rilis di `docs/PROGRESS.md` (tanggal, sha, isi singkat).

## Bila ada masalah

Mundur dengan memajukan `production` ke sha rilis sebelumnya **tidak bisa** tanpa force; pakai
Cloudflare dashboard → Workers → `allweb` → Deployments → **Rollback** ke versi sebelumnya (beri
pemilik langkahnya), lalu perbaiki lewat PR biasa. Migrasi D1 tidak ikut mundur: pakai migrasi
pembalik atau D1 Time Travel.
