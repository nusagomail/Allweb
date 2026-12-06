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

## Struktur skema

- `src/schema/tenant.ts`: `sites`, `domains` (tingkat platform).
- `src/schema/content.ts`: tabel konten BLUEPRINT §6, yaitu media, authors, pages(+translations), posts(+translations), categories, tags, post_categories, post_tags, navigation, redirects, contact_messages, audit_log, serta `page_drafts`, `post_drafts` & `preview_tokens` (alur draf/pratinjau admin, ADR 0015 & 0016).
- `src/schema/shop.ts`: `products`, `product_translations`, `product_variants`, `product_media` (toko, ADR 0034).
- `src/schema/orders.ts`: `orders`, `order_items`, `payments` (pesanan & pembayaran, ADR 0036).
- `src/schema/chat.ts`: `chat_conversations`, `chat_messages` (live chat, ADR 0033). `src/schema/helpers.ts`: kolom `site_id` & cek locale bersama.
  - **Semua** tabel (termasuk terjemahan & relasi) punya `site_id`. Ini dicek tes.
  - Relasi antar-tabel memakai **FK komposit `(id, site_id)`**, jadi database menolak relasi lintas situs.
  - Referensi opsional (cover, avatar, og image, penulis) bersifat RESTRICT: media atau penulis yang masih dipakai tidak bisa dihapus. Menghapus situs menghapus semua kontennya.
  - Teks pendek multi-bahasa (alt, nama kategori/tag, bio) disimpan sebagai JSON `{ id, en }`. Konten panjang disimpan di tabel `*_translations`.
- Isi kolom JSON & input publik divalidasi Zod di `src/validation.ts` (menu, FAQ, redirect, form kontak, dll.).

## Alur perubahan skema

1. Ubah file di `src/schema/`. Setiap tabel konten **wajib** punya kolom `siteId` (`site_id`).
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

## Data demo (seed)

- `seed/local.sql`, `seed/staging.sql`: situs & domain (UPSERT, idempoten).
- `seed/content-local.sql`, `seed/content-staging.sql`: halaman, blog, dan media demo, **dihasilkan** dari
  `seed/content.ts`. Jangan diedit manual: ubah generator lalu jalankan
  `UPDATE_SEED=1 pnpm --filter @allweb/db test`. Tes memastikan file sesuai generator dan valid untuk skema.
  File konten diawali penghapusan semua konten situs demo itu.
- `seed/media/`: gambar demo (diunggah ke R2 di `<siteId>/demo/<file>`).
- Tes paket lain bisa memakai D1 uji lewat `@allweb/db/testing` (`createTestDb`).

## Status migrasi

| Migrasi                                                | Staging             | Production                  |
| ------------------------------------------------------ | ------------------- | --------------------------- |
| `0000_init.sql` (sites, domains)                       | ✅ 2026-12-03       | ✅ 2026-12-03               |
| `0001_content.sql` (14 tabel konten)                   | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0002_page_drafts.sql` (draf halaman, token pratinjau) | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0003_post_drafts.sql` (draf artikel, token artikel)   | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0004_media_library.sql` (nama, fokus, versi media)    | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0005_live_chat.sql` (percakapan & pesan live chat)    | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0006_shop_products.sql` (produk, varian, foto toko)   | otomatis saat merge | ⏳ sebelum rilis berikutnya |
| `0007_shop_orders.sql` (pesanan, item, pembayaran)     | otomatis saat merge | ⏳ sebelum rilis berikutnya |
