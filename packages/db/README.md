# @allweb/db

Skema Drizzle untuk D1, migrasi, dan helper query.

## Aturan akses data (wajib)

- **Data konten selalu lewat `forSite(db, siteId)`**. Helper ini otomatis menambahkan `site_id = ?` ke setiap SELECT/UPDATE/DELETE, mengisi `site_id` pada INSERT, dan menolak perubahan `site_id`.
- **`src/platform.ts`** adalah satu-satunya tempat query lintas tenant: tabel `sites` dan pencarian domain untuk tenant resolver (`findSiteByHostname`).
- `SiteId` adalah tipe _branded_. Dapatkan dari database atau dari `toSiteId(input)` (divalidasi Zod).
- Input eksternal divalidasi dengan schema di `src/validation.ts`.

```ts
import { createDb, forSite, findSiteByHostname, domains } from '@allweb/db';

const db = createDb(env.DB);
const site = await findSiteByHostname(db, url.hostname);
if (site) {
  const list = await forSite(db, site.id).findMany(domains);
}
```

## Alur perubahan skema

1. Ubah `src/schema.ts`. Setiap tabel konten **wajib** punya kolom `siteId` (`site_id`).
2. `pnpm --filter @allweb/db db:generate --name <nama>` membuat `migrations/NNNN_<nama>.sql`.
3. Tinjau SQL-nya, lalu tambah/ubah tes di `test/` dan jalankan `pnpm --filter @allweb/db test` (D1 lokal via Miniflare).
4. Terapkan ke **staging** dulu, lalu production:

   ```sh
   cd apps/web
   npx wrangler d1 migrations apply allweb-staging --remote --env staging
   npx wrangler d1 migrations apply allweb-production --remote
   ```

   Butuh `CLOUDFLARE_API_TOKEN` (otomatis lewat CI di tugas 8). Riwayat migrasi tercatat di tabel `d1_migrations` (format Wrangler).

5. Catatan rollback: D1 tidak punya "down migration" otomatis. Untuk membatalkan, buat migrasi baru yang membalik perubahan, atau pulihkan dengan D1 Time Travel (`wrangler d1 time-travel restore`).

## Status migrasi

| Migrasi                          | Staging       | Production    |
| -------------------------------- | ------------- | ------------- |
| `0000_init.sql` (sites, domains) | ✅ 2026-12-03 | ✅ 2026-12-03 |
