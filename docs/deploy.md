# Deploy (Workers Builds)

Setiap app adalah Worker terpisah yang terhubung ke repo `nusagomail/Allweb` lewat Workers Builds.

| Worker (dashboard)            | `name` di wrangler.jsonc | Root directory | Build command    | Deploy command        |
| ----------------------------- | ------------------------ | -------------- | ---------------- | --------------------- |
| `allweb` (website publik)     | `allweb`                 | `apps/web`     | `pnpm run build` | `npx wrangler deploy` |
| `allweb-admin` (belum dibuat) | `allweb-admin`           | `apps/admin`   | `pnpm run build` | `npx wrangler deploy` |

Catatan:

- **Root directory wajib folder app**, bukan `/`. Dari root repo, Wrangler gagal dengan pesan "application detection logic has been run in the root of a workspace".
- `pnpm install` di folder app tetap memasang seluruh workspace (pnpm membaca `pnpm-workspace.yaml` di folder induk).
- Nama Worker di dashboard harus sama dengan `name` di `wrangler.jsonc` folder tersebut.
- **Admin jangan di-deploy sebelum Cloudflare Access aktif** (BLUEPRINT §11).
- Pemisahan staging/production: konfigurasi utama = production, `env.staging` = staging. Environment dipilih **saat build** lewat `CLOUDFLARE_ENV=staging` (Worker staging bernama `<name>-staging`). Pipeline otomatis staging dibuat di tugas 8.

## Resource Cloudflare (dibuat 2026-12-03, lokasi APAC)

| Binding      | Production                                                     | Staging                                                     |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------------- |
| `DB` (D1)    | `allweb-production` (`5632edc9-e5ea-40e6-a81b-10b771ee42b7`)   | `allweb-staging` (`67bb7260-b2b8-4121-b05f-17e1267f9c2f`)   |
| `MEDIA` (R2) | `allweb-media-production`                                      | `allweb-media-staging`                                      |
| `CACHE` (KV) | `allweb-cache-production` (`98e3b971199142ae93a239729f0edf00`) | `allweb-cache-staging` (`9c317257e6de41648f7002a447cd257b`) |

**Preview per PR** (Workers Previews, deploy command `npx wrangler preview`, root directory `/apps/web`) memakai blok `previews` di `wrangler.jsonc` yang selalu menunjuk resource **staging**, tidak pernah production.

ID resource bukan rahasia (aman ada di repo); akses tetap memerlukan kredensial akun.
