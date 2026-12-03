# Deploy (Workers Builds)

Setiap app adalah Worker terpisah yang terhubung ke repo `nusagomail/Allweb` lewat Workers Builds.

Alur (ADR 0005): **PR → preview** (resource staging) · **merge ke `main` → staging otomatis** · **branch `production` → production** (hanya dengan persetujuan pemilik).

| Worker (dashboard)            | Branch       | Env build                | Root directory | Build command    | Deploy command                                                        |
| ----------------------------- | ------------ | ------------------------ | -------------- | ---------------- | --------------------------------------------------------------------- |
| `allweb` (production)         | `production` | (tidak ada)              | `apps/web`     | `pnpm run build` | `npx wrangler deploy`                                                 |
| `allweb` (preview per PR)     | branch lain  | (tidak ada)              | `apps/web`     | `pnpm run build` | `npx wrangler preview`                                                |
| `allweb-staging`              | `main`       | `CLOUDFLARE_ENV=staging` | `apps/web`     | `pnpm run build` | `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy` |
| `allweb-admin` (belum dibuat) | –            | –                        | `apps/admin`   | `pnpm run build` | `npx wrangler deploy`                                                 |

URL: production `https://allweb.nusagomail.workers.dev`, staging `https://allweb-staging.nusagomail.workers.dev`.

Pemeriksaan kode (format, typecheck, lint, tes, build, E2E) berjalan di GitHub Actions: `.github/workflows/ci.yml`.

## Rilis ke production (hanya setelah pemilik setuju)

1. Pastikan staging sudah dicek dan CI di `main` hijau.
2. Kalau ada migrasi baru, terapkan dulu ke D1 production (lihat `packages/db/README.md`).
3. Majukan branch `production` ke commit `main` yang sudah dicek (fast-forward): `git push origin <sha-main>:refs/heads/production`.
4. Workers Builds otomatis membangun dan mendeploy Worker `allweb`. Cek URL production.

Rollback: majukan `production` ke commit lama, atau pakai **Rollback** di dashboard Worker `allweb` (Deployments).

Catatan:

- **Root directory wajib folder app**, bukan `/`. Dari root repo, Wrangler gagal dengan pesan "application detection logic has been run in the root of a workspace".
- `pnpm install` di folder app tetap memasang seluruh workspace (pnpm membaca `pnpm-workspace.yaml` di folder induk).
- Nama Worker di dashboard harus sama dengan `name` di `wrangler.jsonc` folder tersebut.
- **Admin jangan di-deploy sebelum Cloudflare Access aktif** (BLUEPRINT §11).
- Pemisahan staging/production: konfigurasi utama = production, `env.staging` = staging. Environment dipilih **saat build** lewat `CLOUDFLARE_ENV=staging` (Worker staging bernama `<name>-staging`). Staging dibangun otomatis dari `main` oleh Worker `allweb-staging`.

## Resource Cloudflare (dibuat 2026-12-03, lokasi APAC)

| Binding      | Production                                                     | Staging                                                     |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------------- |
| `DB` (D1)    | `allweb-production` (`5632edc9-e5ea-40e6-a81b-10b771ee42b7`)   | `allweb-staging` (`67bb7260-b2b8-4121-b05f-17e1267f9c2f`)   |
| `MEDIA` (R2) | `allweb-media-production`                                      | `allweb-media-staging`                                      |
| `CACHE` (KV) | `allweb-cache-production` (`98e3b971199142ae93a239729f0edf00`) | `allweb-cache-staging` (`9c317257e6de41648f7002a447cd257b`) |

**Preview per PR** (Workers Previews, deploy command `npx wrangler preview`, root directory `/apps/web`) memakai blok `previews` di `wrangler.jsonc` yang selalu menunjuk resource **staging**, tidak pernah production.

ID resource bukan rahasia (aman ada di repo); akses tetap memerlukan kredensial akun.
