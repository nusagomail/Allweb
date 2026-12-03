# @allweb/core

Mesin bersama untuk `apps/web` & `apps/admin`.

## Tenant resolver (`src/tenant.ts`)

1. `decideHost(url)` menormalisasi hostname (huruf kecil, tanpa titik akhir). `www.` diarahkan 301 ke versi tanpa `www.`, dan IP atau hostname tidak valid dianggap `invalid`.
2. `resolveTenant(hostname, { db, kv })` mencari situs dengan urutan berikut:
   - memori isolate (30 detik)
   - KV `CACHE`, key `tenant:host:<hostname>` (5 menit; hasil "tidak ditemukan" disimpan 60 detik)
   - D1 (`findSiteByHostname`)

   Isi KV divalidasi Zod. Data yang rusak diabaikan.

3. `invalidateTenant(kv, hostname)` dipanggil admin setelah domain atau situs berubah.

## content_version (`src/content-version.ts`)

`getContentVersion` / `bumpContentVersion` membaca dan menaikkan `site:cv:<siteId>` di KV. Nilainya menjadi bagian dari cache key HTML (BLUEPRINT §5). KV bersifat _eventually consistent_: perubahan bisa butuh ±60 detik untuk sampai ke semua lokasi.
