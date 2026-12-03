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
- Pemisahan staging/production diatur di Fase 0 tugas 5 & 8.
