# CLAUDE.md: Konvensi Proyek Allweb

Platform multi-website: 1 repo, 1 Worker publik (`apps/web`) untuk semua domain, 1 dashboard admin (`apps/admin`).
**Sumber kebenaran:** `BLUEPRINT.md` (apa yang dibangun) dan `WORKPLAN.md` (cara & urutan). Kalau ada konflik, dokumen itu menang. Kalau ingin menyimpang, tanya pemilik dulu lalu catat di `docs/decisions/`.

## Awal setiap sesi

1. Baca `docs/PROGRESS.md`, lalu ambil **satu** tugas berikutnya. Jangan lompat fase.
2. Pekerjaan berulang punya skill proyek di `.claude/skills/` (`add-site`, `create-theme`, `create-block`, `db-change`, `seo-geo-check`, `release`): pakai skill itu.
3. Cek ADR di `docs/decisions/`: keputusan di sana mengikat (mis. 0002 dark mode, 0003 CSP hash).
4. Untuk API Astro/Svelte/Cloudflare yang spesifik versi, cek dokumentasi terbaru (MCP `astro-docs`, `svelte`, `cloudflare`). Jangan mengandalkan ingatan.

## Perintah

```sh
pnpm install
pnpm check        # format:check + typecheck + lint + test (wajib lolos sebelum commit)
pnpm format       # rapikan format
pnpm build        # build semua app
pnpm test:e2e     # Playwright 3 viewport (lihat docs/testing.md)
pnpm --filter @allweb/web dev   # dev server (Astro 7 berjalan di background; hentikan: astro dev stop)
```

Matikan telemetri: `ASTRO_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false`.

Node ≥ 22.23, pnpm dikunci di `packageManager`. TypeScript 6.0 (ADR 0004).

## Aturan kode (wajib)

- **TypeScript strict**, tanpa `any`. Semua input eksternal divalidasi **Zod**.
- **Setiap query konten wajib `siteId`**, lewat `forSite(db, siteId)` di `packages/db`. Query lintas tenant hanya di `packages/db/src/platform.ts`. Alur perubahan skema: `packages/db/README.md`.
- **Pisahkan mesin dan tampilan**: logika di `packages/`, desain di `themes/`. Tema tidak boleh membawa library berat secara global.
- **Zero-JS by default**. Islands hanya untuk interaksi, memakai **Svelte** (ADR 0001) dengan `client:visible`/`client:idle`.
- i18n (`id`, `en`) dan dark/light adalah fondasi, bukan tambahan belakangan.
- `apps/web` hanya **membaca** konten. Penulisan hanya untuk data publik terbatas (form kontak) lewat endpoint tervalidasi.
- **Jangan pernah** menaruh secret di kode atau repo; pakai `wrangler secret`. Jangan menambah dependency berat tanpa alasan tertulis di commit.

## Alur kerja

- Rencanakan singkat → tulis tes → implementasi → `pnpm check` + tes.
- Commit kecil dengan pesan jelas (bahasa Indonesia boleh). **Satu PR per tugas** dari branch sesi ke `main`.
- **Merge sendiri** jika semua pemeriksaan lolos (izin pemilik, 2026-12-03). Kalau ada yang gagal, perbaiki dulu atau laporkan.
- Deploy (ADR 0005): PR → preview, merge `main` → staging otomatis, production hanya lewat branch `production` **setelah pemilik setuju** (`docs/deploy.md`).
- Perbarui `docs/PROGRESS.md` di setiap PR. Keputusan arsitektur baru dicatat di `docs/decisions/NNNN-judul.md`.

## Berhenti & tanya pemilik untuk

Akun/login Cloudflare & GitHub, API token, secrets, DNS/domain/Custom Domain, Cloudflare Access, apa pun yang menimbulkan biaya, membuat resource Cloudflare, deploy **production**, skill/plugin pihak ketiga baru, dan keputusan terbuka di BLUEPRINT §16.

## Komunikasi

Pemilik bukan orang teknis. Gunakan **bahasa Indonesia sederhana**. Kalau pemilik harus melakukan sesuatu, beri langkah bernomor yang jelas.
